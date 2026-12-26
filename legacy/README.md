# ZeroDown Hub

**The internal development and QA portal for a Roblox studio — task tickets, multiphase bug verification, team chat, and live game-server moderation in one realtime dashboard.**

![Build](https://img.shields.io/badge/build-passing-brightgreen?style=flat-square)
![Version](https://img.shields.io/badge/version-v.05-blue?style=flat-square)
![License](https://img.shields.io/badge/license-private-lightgrey?style=flat-square)

---

## Overview

Shipping a Roblox experience with a distributed team usually means scattering work across Discord threads, spreadsheets, and the Roblox Creator Dashboard. Task hand-offs get lost, "is this bug actually fixed?" becomes a guessing game, and moderating a live game requires someone with raw API keys on their machine. ZeroDown Hub consolidates that workflow into a single role-aware portal built for how a small studio actually operates.

The hub gives each role a purpose-built workspace: **Admins** assign tasks, review submissions, watch live analytics, and moderate the production game directly; **Developers** pick up tickets, log progress against an auditable timeline, and submit work for review; **Testers** triage bug reports and gate every fix behind a multiphase verification vote before it can be closed. Everything — tasks, bugs, chat, presence — synchronizes across all connected clients in real time over Supabase WebSockets, so the whole team sees the same state without refreshing.

Access is anchored to the studio's Discord server. Signing in with Discord verifies actual guild membership and maps Discord roles to portal roles, so onboarding a new tester is as simple as granting them a role in Discord. A legacy username/password path remains available and transparently migrates old accounts into Supabase Auth on their next login.

## Features

- **Realtime sync over Supabase WebSockets** — a single `useRealtimeSync` hook subscribes to `postgres_changes` on the `messages`, `tasks`, `bug_reports`, and `users` tables, plus dedicated broadcast channels for typing indicators and presence status (`online` / `dnd` / `snooze`). Every dashboard reflects inserts, updates, and deletes instantly, with notification toasts and sound cues respecting each user's status.
- **Live Roblox server control via Open Cloud API** — Admins can ban/unban players (User Restrictions v2, with username→UserId resolution and permanent or timed bans), kick players from active servers, broadcast global messages, and change in-game weather — all through MessagingService topics consumed by the game servers. Every request is authorized **server-side from the session cookie**; the caller can never assert their own identity through the request body.
- **Discord OAuth with guild and role enforcement** — the auth callback exchanges the OAuth code, then verifies the user is a member of the studio's Discord server through the bot API. Discord role IDs map to portal roles (Admin > Tester > Developer, by priority); users outside the guild or without an authorized role are signed out immediately.
- **Legacy → Supabase Auth migration** — auth-first login with a transparent fallback that registers unmigrated legacy accounts into Supabase Auth on the fly, links the `auth_id`, and reconciles role metadata (`lib/supabase/sync-role.ts`) so middleware and pages never disagree about who you are.
- **Task ticket system with an audited timeline** — tickets move through statuses (Open, In Progress, In Review, Waiting on Test, Needs Revision...) and every event — claims, submissions, revisions, reopens, attachments — is appended to a per-ticket timeline, with legacy fields back-filled into the same view.
- **QA / bug tracking with multiphase verification** — a fix is never "done" on the developer's word. Bugs in `Fixed Pending to test` require **3 independent tester confirmations** to auto-close as `Verified Fixed`; 3 negative votes automatically reopen the ticket and notify the team. A live `n/3` verification strip shows progress on every fixed bug.
- **Zendesk-style team chat** — global and direct channels with typing indicators, presence dots, unread badges, emoji reactions, image attachments, and system notifications routed into a per-user notification tray.
- **Inline media previews** — compact image/video/file previews (`MediaPreview`) rendered directly inside chat messages, ticket timelines, and bug reports, with lightbox expansion and download.
- **Dashboards with live analytics** — the Admin overview renders donut, bar, and sparkline charts derived directly from the realtime sync state (task distribution, bug flow, team activity), not from stale snapshots.
- **Role-gated routing** — `proxy.ts` middleware redirects unauthenticated visitors to login and keeps each role inside its own dashboard (`/admin`, `/tester`, `/dashboard`).

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router) |
| Language | TypeScript 5 |
| UI runtime | React 19 |
| Backend / DB / Auth / Realtime | [Supabase](https://supabase.com) (`@supabase/ssr`, `supabase-js`) |
| Styling | Tailwind CSS v4 |
| Components | shadcn/ui (Radix primitives), lucide-react icons |
| UX extras | framer-motion, sonner (toasts), next-themes |
| External APIs | Roblox Open Cloud v2, Discord API v10 |

## Getting Started

### Prerequisites

- **Node.js 20+** and npm
- A **Supabase project** with the Discord OAuth provider enabled and tables `users`, `tasks`, `messages`, `bug_reports`
- A **Discord bot** invited to your studio's server (used server-side to verify membership and roles)
- A **Roblox Open Cloud API key** scoped to your universe (User Restrictions read/write + Messaging Service publish)

### Installation

```bash
git clone <repo-url>
cd roblox-dev-hub
npm install
```

### Environment variables

Create a `.env.local` in the project root. These are **all** the variables read by the application code:

```bash
# ── Supabase ────────────────────────────────────────────────────────────────
# Project URL and anon key — Supabase Dashboard → Project Settings → API.
# Used by the browser client, the SSR server client, and the proxy middleware.
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# ── Discord (server-side only) ──────────────────────────────────────────────
# Bot token — Discord Developer Portal → your app → Bot. The bot must be in
# your guild; it is used to fetch member/role data during the OAuth callback.
DISCORD_BOT_TOKEN=your-bot-token
# Your Discord server ID (right-click server → Copy Server ID, Developer Mode on).
DISCORD_GUILD_ID=123456789012345678
# Role IDs mapped to portal roles, checked in priority order Admin → Tester → Dev.
# Right-click each role in Server Settings → Roles → Copy Role ID.
DISCORD_ROLE_ADMIN=123456789012345678
DISCORD_ROLE_TESTER=123456789012345678
DISCORD_ROLE_DEV=123456789012345678

# ── Roblox Open Cloud (server-side only) ────────────────────────────────────
# Universe ID — Creator Dashboard → your experience → copy Universe ID.
ROBLOX_UNIVERSE_ID=1234567890
# API key — Creator Dashboard → Open Cloud → API Keys. Grant the
# user-restrictions and messaging-service scopes for this universe.
ROBLOX_API_KEY=your-open-cloud-api-key
```

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You will land on the login page; sign in with Discord (guild members with a mapped role) or legacy credentials.

## Project Structure

```
roblox-dev-hub/
├── app/
│   ├── page.tsx                     # Login: auth-first + legacy→Supabase Auth migration, Discord OAuth
│   ├── admin/page.tsx               # Admin dashboard: tasks, analytics, team mgmt, Roblox moderation
│   ├── dashboard/page.tsx           # Developer dashboard: ticket queue, chat, bug reports
│   ├── tester/page.tsx              # Tester dashboard: bug triage and fix verification
│   ├── auth/callback/route.ts       # Discord OAuth callback: guild check, role mapping, profile upsert
│   └── api/roblox/moderation/       # Open Cloud proxy: bans/kicks/broadcast/weather (admin-only, session-authorized)
├── components/
│   ├── AppSidebar.tsx               # Icon rail: navigation, notifications tray, presence/status menu
│   ├── AppVersionFooter.tsx         # Version stamp
│   ├── features/
│   │   ├── TicketQueue.tsx          # Task tickets with audited event timeline
│   │   ├── BugTicketQueue.tsx       # Bug tracking + 3-vote multiphase verification
│   │   ├── ChatSystem.tsx           # Zendesk-style chat (global + DMs, typing, reactions)
│   │   ├── RobloxModeration.tsx     # Admin UI for live game-server actions
│   │   ├── MediaPreview.tsx         # Inline image/video/file previews + lightbox
│   │   ├── FeedbackPanel.tsx        # Feedback submission/review flow
│   │   └── OnboardingTutorial.tsx   # First-run walkthrough
│   └── ui/                          # shadcn/ui primitives + lightweight chart components
├── hooks/
│   └── useRealtimeSync.tsx          # All realtime state: postgres_changes + broadcast channels
├── lib/
│   ├── supabase/
│   │   ├── client.ts                # Browser client (@supabase/ssr)
│   │   ├── server.ts                # Server client (cookies-aware)
│   │   ├── middleware.ts            # Session refresh used by proxy.ts
│   │   └── sync-role.ts             # Profile resolution + auth-metadata role reconciliation
│   ├── db.ts                        # Typed table accessors (users/tasks/messages/bug_reports)
│   ├── types.ts                     # Shared domain types (statuses, timeline events)
│   └── sound.ts                     # Notification chimes (status-aware)
├── proxy.ts                         # Next.js 16 middleware (see note below)
└── SECURITY.md                      # Known security debt — read before deploying
```

> **Note on `proxy.ts`:** in Next.js 16 the `middleware.ts` filename is deprecated; request middleware lives in `proxy.ts` and exports a `proxy()` function. This file handles Supabase session refresh and all role-based route guarding.

Top-level `scratch/` and the loose `*.py` / `*.js` scripts at the repo root are one-off development utilities, not part of the application.

## Architecture

> 📐 **Architecture diagram — coming soon**
>
> | Browser (React 19) | ⇄ | Supabase (Postgres + Auth + Realtime) |
> | :---: | :---: | :---: |
> | `proxy.ts` session guard | ⇄ | Discord API v10 (membership/roles) |
> | `/api/roblox/moderation` | ⇄ | Roblox Open Cloud v2 (restrictions, messaging) |

### Screenshots

<!--
┌──────────────────────────┬──────────────────────────┐
│ Admin dashboard          │ Bug verification queue   │
│ (screenshot placeholder) │ (screenshot placeholder) │
├──────────────────────────┼──────────────────────────┤
│ Team chat                │ Roblox moderation panel  │
│ (screenshot placeholder) │ (screenshot placeholder) │
└──────────────────────────┴──────────────────────────┘
-->

| Admin dashboard | Bug verification |
| :---: | :---: |
| *coming soon* | *coming soon* |
| **Team chat** | **Roblox moderation** |
| *coming soon* | *coming soon* |

## Security Notes

This project carries documented security debt that requires server/database work — see [`SECURITY.md`](./SECURITY.md) for the full, prioritized list before deploying anywhere real. Highlights:

- **Row-Level Security is not yet enabled** on `users`, `tasks`, `messages`, or `bug_reports`; role checks in the UI and middleware are currently advisory.
- **The legacy `password` column in `public.users` stores plaintext.** The migration of all accounts to Supabase Auth is in progress; the column is slated for removal once it completes.
- **The role claim lives in client-writable `user_metadata`**, so the `proxy.ts` guard can be bypassed until the role moves to `app_metadata` or is verified against an RLS-protected table. (The Roblox moderation API already re-verifies the Admin role server-side against the `users` table.)

These items are tracked honestly rather than hidden — treat the current build as suitable for trusted internal use only.

## Versioning & Credits

**v.05** — built by **AoshyDev**.
