-- 0002_pin_privileged_columns.sql
-- Closes the residual privilege-escalation gap left by 0001.
--
-- 0001's `users_update_own` policy lets an authenticated user update THEIR OWN
-- row — which still includes the `role` and `auth_id` columns. A user could run
-- `supabase.from('users').update({ role: 'Admin' }).eq('auth_id', myUid)` and
-- escalate. This trigger pins `role` and `auth_id`: they can only change when the
-- request runs as the SERVICE ROLE (i.e. the app's admin server routes). Normal
-- authenticated/anon updates that try to change them are rejected.
--
-- Apply AFTER 0001.

begin;

create or replace function public.prevent_privilege_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  jwt_role text;
begin
  -- PostgREST exposes the connection role in the JWT claims. The service role
  -- (used by the admin routes) is 'service_role' and is allowed through.
  jwt_role := coalesce(
    current_setting('request.jwt.claim.role', true),
    (current_setting('request.jwt.claims', true)::json ->> 'role')
  );

  if jwt_role is distinct from 'service_role' then
    if new.role is distinct from old.role then
      raise exception 'role can only be changed by an administrator';
    end if;
    if new.auth_id is distinct from old.auth_id then
      raise exception 'auth_id cannot be changed';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists users_pin_privileged_columns on public.users;
create trigger users_pin_privileged_columns
  before update on public.users
  for each row
  execute function public.prevent_privilege_change();

commit;
