# Security Debt — requires server/database changes

Issues that client-side code cannot fix. Ordered by severity.

## 1. Plaintext passwords in `public.users`
The `password` column stores plaintext and is readable/writable with the anon key.
Mitigations applied in code (auth-first login, `fetchUsers` strips the column,
admin form no longer pre-fills it) reduce exposure but do not remove it.

**Required:**
- Finish migrating every account to Supabase Auth, then `DROP COLUMN password`.
- Until then, move the legacy-login verification (`app/page.tsx`, "Legacy fallback")
  into a server route using the service-role key, and hash the column (bcrypt).

## 2. No Row-Level Security
All tables (`users`, `tasks`, `messages`, `bug_reports`) are fully readable and
writable by any holder of the anon key. Every role/permission check in the UI is
advisory only.

**Required (minimum policy set):**
- `users`: SELECT for authenticated, no `password` column grant; UPDATE only own row.
- `tasks` / `bug_reports` / `messages`: SELECT/INSERT for authenticated; UPDATE/DELETE
  restricted by role claim or a `is_admin()` security-definer function.

## 3. Role lives in client-writable `user_metadata`
`proxy.ts` route guards read `user.user_metadata.role`. Supabase lets any user update
their own `user_metadata` (`supabase.auth.updateUser({ data: { role: 'Admin' } })`),
so the middleware guard can be bypassed. The dashboards re-check against the `users`
table, but with RLS off that row is also attacker-writable.

**Required:** store the role in `app_metadata` (only writable via service role / Auth
admin API) or verify against the `users` table under RLS inside the proxy.

## 4. Dual credential stores drift
Admin password edits write only to `public.users.password`; Supabase Auth never
learns the new value, so the edit does not change what the user logs in with.

**Required:** an admin server route using the Auth Admin API
(`auth.admin.updateUserById`) that updates both stores atomically.

## 5. Concurrent JSON timeline updates lose events
`tasks.timeline` / `progressMessage` are updated read-modify-write from multiple
clients. Two simultaneous writers silently drop each other's events.

**Required:** a Postgres RPC that appends server-side, e.g.
`update tasks set timeline = coalesce(timeline,'[]'::jsonb) || $event where id = $id`.
