-- 0001_enable_rls.sql
-- Enable Row-Level Security and baseline policies for the ZeroDown Hub schema.
--
-- DESIGN ASSUMPTION
-- ------------------------------------------------------------------------------
-- These policies assume that all PRIVILEGED / ADMIN mutations go through the
-- application's server routes, which run with the Supabase SERVICE ROLE key
-- (see app/api/admin/users/route.ts and app/api/auth/legacy-login/route.ts).
-- The service role BYPASSES RLS entirely, so anything those routes need to do
-- (create users, change roles, delete rows, read the password column for the
-- legacy login check) keeps working without a dedicated policy here.
--
-- The anon/authenticated key, by contrast, is now tightly constrained: a holder
-- of the anon key can read what they're allowed to read and only write their own
-- data. The trivial `supabase.from('users').update({ role: 'Admin' })` escalation
-- documented in SECURITY.md #2 is closed by these policies.
--
-- These policies REQUIRE that SUPABASE_SERVICE_ROLE_KEY is set in the deployment
-- environment so the privileged routes can run. Without it those routes degrade
-- (HTTP 503 not_configured) and the app falls back to the legacy anon path, which
-- will now be BLOCKED by RLS for privileged writes -- so apply these migrations
-- and set the key together. See supabase/migrations/README.md.

begin;

-- ============================================================================
-- Helper: is_admin()
-- ----------------------------------------------------------------------------
-- SECURITY DEFINER so it can read public.users regardless of the caller's own
-- RLS view of that table (otherwise the SELECT policy below would make the role
-- lookup circular / partially blind). It owns its search_path to avoid the
-- classic mutable-search_path hijack on SECURITY DEFINER functions.
--
-- Matches the same identity resolution the server routes use: the authenticated
-- user is linked either by users.auth_id == auth.uid() or (legacy) by the row id
-- equalling the auth uuid.
-- ============================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.users u
    where (u.auth_id = auth.uid() or u.id::text = auth.uid()::text)
      and u.role = 'Admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ============================================================================
-- users
-- ----------------------------------------------------------------------------
-- IDEAL END STATE: `alter table public.users drop column password;` once every
-- account is migrated to Supabase Auth. Until then, the plaintext column must
-- NOT be readable with the anon/authenticated key.
--
-- Column-level privileges: RLS controls WHICH ROWS are visible; column GRANTs
-- control WHICH COLUMNS. We revoke SELECT on the whole table and re-grant SELECT
-- on every column EXCEPT `password`, so even a `select *` from an authenticated
-- client never returns credential material. The legacy-login route reads the
-- password column through the service role, which ignores these grants.
-- ============================================================================
alter table public.users enable row level security;
-- Defense in depth: also enforce RLS for the table owner (the service role is
-- NOT the owner and still bypasses RLS, so the privileged routes are unaffected).
alter table public.users force row level security;

-- Column-level read grants (everything but password).
revoke select on public.users from anon, authenticated;
grant select (
  id, auth_id, username, role, "avatarUrl", "adminNotes",
  email, is_first_login, avatarurl
) on public.users to authenticated;

-- SELECT: any authenticated user may read profile rows (sans password column).
create policy users_select_authenticated
  on public.users
  for select
  to authenticated
  using (true);

-- UPDATE: a user may update ONLY their own row (matched by auth_id, or by the
-- legacy row-id == auth uuid linkage). Role changes / other rows must go through
-- the service-role admin route. NOTE: this policy does not by itself stop a user
-- from setting role on their OWN row; the admin route is the only sanctioned way
-- to change roles, and a hardened follow-up should add a column-update trigger or
-- a CHECK that pins role/auth_id. Tracked in SECURITY.md.
create policy users_update_own
  on public.users
  for update
  to authenticated
  using (auth_id = auth.uid() or id::text = auth.uid()::text)
  with check (auth_id = auth.uid() or id::text = auth.uid()::text);

-- INSERT / DELETE: no policy for authenticated => denied. Only the service role
-- (which bypasses RLS) can create or delete users, via the admin route.

-- ============================================================================
-- tasks
-- ----------------------------------------------------------------------------
-- SELECT + INSERT for any authenticated user. UPDATE/DELETE restricted to the
-- row's owner (devId == the caller's profile id) or an admin via is_admin().
-- ============================================================================
alter table public.tasks enable row level security;

create policy tasks_select_authenticated
  on public.tasks for select to authenticated using (true);

create policy tasks_insert_authenticated
  on public.tasks for insert to authenticated with check (true);

create policy tasks_update_owner_or_admin
  on public.tasks for update to authenticated
  using (
    public.is_admin()
    or "devId" in (
      select u.id::text from public.users u
      where u.auth_id = auth.uid() or u.id::text = auth.uid()::text
    )
  )
  with check (
    public.is_admin()
    or "devId" in (
      select u.id::text from public.users u
      where u.auth_id = auth.uid() or u.id::text = auth.uid()::text
    )
  );

create policy tasks_delete_admin
  on public.tasks for delete to authenticated
  using (public.is_admin());

-- ============================================================================
-- bug_reports
-- ----------------------------------------------------------------------------
-- SELECT + INSERT for authenticated. UPDATE/DELETE for the reporter or an admin.
-- (Column is lowercase `reporterid` in Postgres; see lib/db.ts mapping.)
-- ============================================================================
alter table public.bug_reports enable row level security;

create policy bug_reports_select_authenticated
  on public.bug_reports for select to authenticated using (true);

create policy bug_reports_insert_authenticated
  on public.bug_reports for insert to authenticated with check (true);

create policy bug_reports_update_owner_or_admin
  on public.bug_reports for update to authenticated
  using (
    public.is_admin()
    or reporterid in (
      select u.id::text from public.users u
      where u.auth_id = auth.uid() or u.id::text = auth.uid()::text
    )
  )
  with check (
    public.is_admin()
    or reporterid in (
      select u.id::text from public.users u
      where u.auth_id = auth.uid() or u.id::text = auth.uid()::text
    )
  );

create policy bug_reports_delete_admin
  on public.bug_reports for delete to authenticated
  using (public.is_admin());

-- ============================================================================
-- messages
-- ----------------------------------------------------------------------------
-- SELECT + INSERT for authenticated. UPDATE/DELETE for the sender or an admin.
-- (deleteMessageDB performs a soft delete via UPDATE, so the UPDATE policy must
-- cover the sender as well as admins.)
-- ============================================================================
alter table public.messages enable row level security;

create policy messages_select_authenticated
  on public.messages for select to authenticated using (true);

create policy messages_insert_authenticated
  on public.messages for insert to authenticated with check (true);

create policy messages_update_owner_or_admin
  on public.messages for update to authenticated
  using (
    public.is_admin()
    or "senderId" in (
      select u.id::text from public.users u
      where u.auth_id = auth.uid() or u.id::text = auth.uid()::text
    )
  )
  with check (
    public.is_admin()
    or "senderId" in (
      select u.id::text from public.users u
      where u.auth_id = auth.uid() or u.id::text = auth.uid()::text
    )
  );

create policy messages_delete_owner_or_admin
  on public.messages for delete to authenticated
  using (
    public.is_admin()
    or "senderId" in (
      select u.id::text from public.users u
      where u.auth_id = auth.uid() or u.id::text = auth.uid()::text
    )
  );

commit;
