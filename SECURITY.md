# Security Debt — requires server/database changes

Issues that client-side code cannot fix. Ordered by severity.

> Audited 2026-06-16. Items 1–5 are the original architectural debt (still
> open — they need Supabase/server work). Items 6–10 were added by that audit.
> **None of these block the build, but several block a public production launch.**

> **2026-07-28 hardening pass — items 6–10 are now closed in code.**
> - **[CODE READY]** #6 uploads: `lib/db.ts uploadFileToStorage` enforces a MIME
>   allowlist (no `svg`/`html`), a matching extension, a 25 MB cap and a
>   magic-byte check, and pins `contentType` with `upsert: false`. *Residual:* it
>   runs in the browser, so a caller hitting Storage directly with the anon key is
>   still unconstrained — that needs a Storage policy. See the note in the code.
> - **[CODE READY]** #7 URL schemes: `lib/safe-url.ts` allowlists `http/https/blob`
>   (a `blob:` must wrap an http(s) origin) and is applied to every DB-backed
>   `src` plus all three `window.open` call sites, which now also pass
>   `noopener,noreferrer`. Covered by `lib/safe-url.test.ts`.
> - **[CODE READY]** #8 moderation hardening: `senderName` is derived from the
>   authenticated profile instead of the request body (no more attribution
>   spoofing in Roblox's permanent log), `duration` is validated against
>   `^(-1|\d{1,9})s$`, broadcast/reason text is capped, admin identity is checked
>   *before* the body is parsed, there is a per-admin rate limit (20/min), and
>   upstream Roblox error bodies are logged but never returned to the browser.
> - **[CODE READY]** #9 headers: `next.config.ts` sets CSP, `nosniff`,
>   `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` and HSTS, and
>   disables `poweredByHeader`. *Deliberately not strict:* `script-src` keeps
>   `'unsafe-inline'` and `style-src` allows inline styles, because framer-motion
>   animates through the `style` attribute. The nonce-based upgrade is described
>   in the file.
> - **[ACTION]** #0 is still the blocker and still needs a human. Nothing in this
>   pass touched git history.

> **2026-06-16 backend-security pass — what is now covered by code.**
> The SQL + server routes below are merged; they DEGRADE gracefully and the app
> keeps working before the operator acts. Status legend: **[CODE READY]** done in
> code, **[ACTION]** still needs a human.
> - **[CODE READY]** RLS policies for `users`/`tasks`/`bug_reports`/`messages`
>   incl. `is_admin()` security-definer + a column GRANT hiding `users.password`:
>   `supabase/migrations/0001_enable_rls.sql` (covers #2; mitigates #1, #3).
> - **[CODE READY]** Server-only service-role client `lib/supabase/admin.ts`
>   (`getServiceClient()` → null when the key is unset, so the build stays green).
> - **[CODE READY]** Server legacy-login `app/api/auth/legacy-login/route.ts`
>   replaces the browser-side `.eq('password', …)` (#1). `app/page.tsx` calls it
>   first and falls back to the old client query only on `503 not_configured`.
> - **[CODE READY]** Server-side privileged user mutations
>   `app/api/admin/users/route.ts` (POST/PATCH/DELETE, admin verified from the
>   session like the moderation route, executed with the service role). `lib/db.ts`
>   `createUserDB`/`updateUserDB`/`deleteUserDB` route through it and fall back to
>   the anon path on `503`/failure (#2).
> - **[CODE READY]** `BackupPasswordPrompt` is now a Radix `Dialog` (focus trap,
>   `aria-modal`, semantics) and routes its DB write through the admin path (#10
>   partial — other modals still pending).
> - **[ACTION]** Run `supabase/migrations/0001_enable_rls.sql` (see that dir's
>   README), set `SUPABASE_SERVICE_ROLE_KEY`, rotate the leaked credential
>   (item 0), and `DROP COLUMN password` once every account is migrated to Auth.
>   Without the key the new routes return `503` and the app uses the old anon
>   paths; once RLS is on, those fallbacks are blocked, so apply the migration
>   and set the key together.

## 0. URGENT — leaked superadmin credential (action required by a human) — STILL OPEN

> **Verified still exploitable on 2026-07-28.** The blobs remain reachable in
> history (`git show <commit-before-removal>:scratch/test-signin-gekkoh.js`), the
> repository is public, and the app is live. Removing the files from the working
> tree did not remove them from history. **This is the only item on this page
> that no code change can close** — it needs the rotation + purge below.

GekkoH's real password was committed in plaintext (`scratch/test-signin-gekkoh.js`
and `proyecto_nextjs_unificado.txt`). Those files have been **removed from the
working tree and `scratch/` is now gitignored**, but the credential REMAINS IN GIT
HISTORY.

**Required (cannot be done from app code):**
- Rotate GekkoH's password now (Supabase Auth + the `users` row + Discord if reused).
- Purge the secret from history (`git filter-repo` / BFG) and force-push, or rotate
  and accept the historical exposure. Rotate the Supabase anon key/project if it was
  ever paired with a permissive setup.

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
advisory only — including the admin Team Management "only GekkoH" gate, which is a
client-side string check (`TeamManagementTab`) and is trivially bypassed with a
direct `supabase.from('users').update({ role: 'Admin' })`.

**Required (minimum policy set):**
- `users`: SELECT for authenticated, no `password` column grant; UPDATE only own row.
- `tasks` / `bug_reports` / `messages`: SELECT/INSERT for authenticated; UPDATE/DELETE
  restricted by role claim or a `is_admin()` security-definer function.
- Move privileged mutations (`lib/db.ts` user/task/bug writes) behind Route Handlers
  that verify session + role server-side.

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

## 6. Unvalidated file uploads (SVG/HTML can be stored and executed)
`lib/db.ts uploadFileToStorage` does no server-side MIME/size/extension check; the
client `accept="image/*"` includes SVG and is trivially bypassed by calling Storage
directly. An uploaded `.svg`/`.html` opened via `window.open` runs JS on the origin.

**Required:** validate MIME + size in a Route Handler or Storage policy; allowlist
extensions excluding `svg`/`html`; serve uploads with `Content-Disposition: attachment`
from a separate sandbox domain.

## 7. Unsanitized URL schemes in `<img>/<video> src` and `window.open`
`avatarUrl` / attachment / chat `imageUrl` values come straight from the (writable)
DB into `src` and `window.open`. A `data:text/html,...` value opened in a new tab is
stored XSS.

**Required:** allowlist `https:`/`blob:` schemes; reject `data:`/`javascript:` before
rendering or opening. Prefer Storage uploads over base64 `data:` URLs in chat.

## 8. Roblox moderation API — hardening (authz itself is correct)
`checkAdminAuth()` is properly server-side (identity from the session, not the body).
Remaining gaps: `senderName` is taken from the request body (attribution spoofing in
Roblox logs); `duration` is forwarded to Open Cloud unvalidated; broadcast text is
unsanitized; no rate limiting.

**Required:** derive `senderName` from the authenticated profile; validate `duration`
(`^(-1|\d+)s$`); cap message length; add per-admin rate limiting.

## 9. No security headers / CSP
`next.config.ts` sets no `headers()` and there is no Content-Security-Policy. A strict
CSP would blunt items 6 and 7.

**Required:** add CSP (`script-src 'self'`), `X-Content-Type-Options: nosniff`,
`Referrer-Policy`, `X-Frame-Options`.

## 10. Modals lack dialog semantics / focus trap
`BackupPasswordPrompt` (a blocking credential modal), the create/deny modals in the
queues, and the tutorial overlay have no `role="dialog"`/`aria-modal`, no focus trap,
and no Escape-to-close.

**Required:** migrate to the Radix `Dialog` primitive (already a dependency) for
built-in focus trap, `aria-modal`, and Escape handling.

