# Access and operations

- Report issues privately to the studio owner. Remove session cookies, invitation codes, credentials, user content and private URLs from any reproductions.
- GoBig staff authenticate with Zoho through the studio. A one-minute code requires the original browser verifier. The two apps keep independent host-only HttpOnly cookies. Studio expiry and revocation also block the QA session.
- Only administrators issue tester accounts. They cannot create studio identities here. Disabled and reissued accounts lose their existing sessions. Password hashes use Argon2id with 19 MiB, three iterations and one lane. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- User permissions are checked in the database on each request. Testers have no access to staff tasks, screenshots on those tasks, the archive, insights, or staff administration. Ordinary staff cannot access the owner’s archive.
- Keep credentials in the deployment’s production environment and out of client bundles. API responses and screenshot delivery use private no-store headers. The server decodes only supported, size-limited raster images, removes metadata, and generates WebP previews.
- Prior ZeroDown authentication and secrets are obsolete. Rotate any credential shared with the legacy system. Never restore its account tables or reactivate its obsolete login flows. Retained files in `legacy/` are excluded from Next.js and Vercel. The deployed app uses only the GoBig database gateway.
- Keep raw exports offline. Review historical text for private information before creating a new internal task. Do not include fixtures, test tickets or backup files in releases.
