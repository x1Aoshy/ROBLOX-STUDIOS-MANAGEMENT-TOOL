# Supabase migrations

SQL deliverables to enable Row-Level Security (RLS) and lock down privileged
mutations. **You (the operator) run these** — they are not applied automatically
by the app.

## Order of application

Apply in numeric order:

1. `0001_enable_rls.sql` — enables RLS on `users`, `tasks`, `bug_reports`,
   `messages`; adds the `is_admin()` security-definer helper; restricts the
   `users.password` column so it is never readable with the anon key.

Run via the Supabase SQL editor (paste the file) or the CLI:

```bash
supabase db push          # if you manage this project with the Supabase CLI
# or, against a connection string:
psql "$SUPABASE_DB_URL" -f supabase/migrations/0001_enable_rls.sql
```

## REQUIRED before / alongside applying

These migrations assume privileged writes go through the app's **server routes
running with the service role**. You MUST set the service-role key, or those
routes return `503 not_configured` and (post-RLS) privileged writes will fail:

```
SUPABASE_SERVICE_ROLE_KEY=<your project's service_role key>
```

Set it in Vercel Project → Environment Variables (and `.env.local` for local
dev). It is read **only** on the server (`lib/supabase/admin.ts`); never expose
it to the client and never prefix it with `NEXT_PUBLIC_`.

> Roll out the migration and the service-role key **together**. With RLS on but
> no service key, the privileged routes degrade to the anon fallback, which RLS
> now blocks — so admin user management would break until the key is set.

## Follow-up hardening (still manual)

- `alter table public.users drop column password;` once every account is
  migrated to Supabase Auth. This is the real fix for the plaintext-credential
  debt; the column GRANT in `0001` is only a stopgap.
- Rotate the leaked superadmin credential and purge it from git history
  (SECURITY.md item 0).
- Consider a trigger/CHECK on `users` that pins `role` and `auth_id` on
  self-updates so a user cannot escalate their own row's role.
