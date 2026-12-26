# GoBig Studios · Bug Panel

[Open the bug panel](https://bugs.gobigstudios.org) · [Studio panel](https://panel.gobigstudios.org)

This is the issue tracker for the GoBig Studios Roblox team. Bugs, feedback, internal tasks and discussion are organized by experience. The four experiences and their universe IDs are defined in [the shared model](lib/model.ts).

## Working with the team

- Select **Open bug panel** in the studio dashboard or open Bugs directly. Members can use **Continue with Zoho** or **Sign in with a password** and complete the studio verification steps. In the same browser a verified session carries over in a one-time exchange, including the selected ticket or game. After an explicit sign-out, choose a method to sign back in.
- Administrators open **Testers → Invite tester**, choose a username and share the generated link privately with that tester. The link is valid once for 48 hours. The tester chooses a password and can then log in with that username. No email or Zoho account is needed. Reissuing an invite invalidates previous passwords and sessions.
- Testers can select **Account menu → Change password**. They verify their current password and sign back in on every device. For a forgotten password, a studio administrator can issue a new private invite.
- The dashboard opens the queue filtered to the selected game. Verified staff can review a player comment in **Feedback** and create one internal task. Opening the same comment again takes staff to the linked ticket. Only the reviewed title and description are shared with staff. Tester accounts cannot read these tasks.
- Players can describe the device, build, steps to reproduce, expected and actual results, with one optional screenshot per report or comment. These fields follow the [Jira bug reporting template](https://www.atlassian.com/software/jira/templates/bug-report). Keep sensitive data out of reports and screenshots.
- In **Issues**, switch between the list and board, search for an ID such as GB-42, filter by game, type, state or priority, or use a personal queue. Select a ticket to see its report, activity and reply box in the reading pane. On a phone, use the back arrow to return to the filtered queue. Outside a text field, press `/` to search, `J` or `K` to move and `N` to create a ticket. Staff can create internal tasks, manage priority and dates, and submit fixes for testing. Administrators can assign work. Developers can pick up unassigned work.
- Each QA round counts one vote per tester. Three passes close an issue and three failures reopen it. Failure reports require a reason. Staff can review the timeline.
- **Insights** computes the current workload, critical and overdue items, plus reports filed over 14 UTC days, using the entire selected scope. The last day is still in progress. The owner can review historical records under **History archive** in the account menu. A reviewed record can be attached to one experience as an internal task. These records stay separate from the live queue and totals until reviewed.
- **Discussion** keeps a separate thread per experience. Everyone with access to that game’s QA workspace can read its channel. Use a private channel for credentials and invitation links.

## Local development

Use Node 22.12+ or 24 and npm. Run `npm ci`, then `npm run dev`. Open [the local app](http://127.0.0.1:3070). Use the exact loopback hostname. The matching GoBig studio runs on port 3000. Use separate development credentials and an isolated database for changes or fixtures.

The server needs three values in an ignored `.env.local` file.

| Variable | Purpose |
| --- | --- |
| `GOBIG_DATA_URL` | Supabase project origin |
| `GOBIG_DATA_KEY` | Publishable Supabase API key |
| `GOBIG_QA_GATEWAY` | 32 random bytes encoded as lowercase hex, restricted to the server |

The studio project owns schema migrations. They provide the two public RPC entry points `gobig_bug_launch` and `gobig_qa_request`. The database stores the SHA-256 digest of the gateway credential. Never use a service role key. The studio project and the bug tracker have separate server credentials. Testers cannot open the studio or read its data.

The footer **Dark mode** preference is shared across the GoBig sites. Each site keeps its own sign-in cookies.

Run `npm run check` for type generation, TypeScript, ESLint, automated tests and a production build. The studio repo adds isolated PostgreSQL integration tests for every role, including revoked sessions, inherited studio permissions, archived records, screenshots, vote rounds and multi-page totals. Review the layout at 320 px and above, keyboard navigation and both color themes. [WCAG reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) covers the minimum width.

## Releases and history

The production branch is `main`. The Vercel project is `roblox-dev-hub`. Only the canonical bug panel accepts credentials. The previous production alias redirects to it. Preview releases must not receive production secrets.

The [original source](legacy/) remains available for reference outside the build. Legacy login, moderation commands, Discord and unrestricted database clients are inactive. See [security notes](SECURITY.md) before reusing anything. No account export, uploaded media, real issue data or production credentials belong in Git.

For offline review, run `npx --no-install tsx scripts/prepare-legacy.ts --help`. Only pass issue or task JSON exports from a protected folder outside the repository. Without an explicit map the game remains unknown. This tool neither contacts a server nor writes to a database.
