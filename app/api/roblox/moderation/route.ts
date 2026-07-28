import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** The authenticated admin behind a request. Never derived from the body. */
type AdminIdentity = { id: string; username: string };

// Resolve the caller's identity from the session cookie and verify they are an Admin.
// The caller can never assert their own identity via params/body.
//
// Returns the profile (not just a boolean) so callers can attribute actions to
// the real admin: `senderName` used to come from the request body, which let any
// admin forge another admin's name into Roblox's permanent moderation log.
async function checkAdminAuth(): Promise<AdminIdentity | null> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('users')
      .select('id, username, role')
      .or(`auth_id.eq.${user.id},id.eq.${user.id}`)
      .maybeSingle();

    if (error || !data) return null;
    if (data.role !== 'Admin') return null;

    return { id: String(data.id), username: data.username || 'Administrator' };
  } catch (err) {
    console.error('Error verifying admin authorization:', err);
    return null;
  }
}

/**
 * Per-admin rate limit for moderation actions.
 *
 * These endpoints ban players and broadcast to every running server, so a stuck
 * loop (or a stolen session) is expensive. Keyed by admin id rather than IP: the
 * identity is already verified, and it survives the admin changing networks.
 *
 * In-memory, so on serverless it is per-instance. That still blunts the runaway
 * case; a shared store (Upstash/Redis) is the upgrade if this ever runs hot.
 */
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_ACTIONS = 20;
const moderationHits = new Map<string, number[]>();

function withinRateLimit(adminId: string): boolean {
  const now = Date.now();
  const recent = (moderationHits.get(adminId) || []).filter((ts) => now - ts < RATE_WINDOW_MS);

  if (recent.length >= RATE_MAX_ACTIONS) {
    moderationHits.set(adminId, recent);
    return false;
  }

  recent.push(now);
  moderationHits.set(adminId, recent);

  if (moderationHits.size > 500) {
    for (const [key, times] of moderationHits) {
      if (times.every((ts) => now - ts >= RATE_WINDOW_MS)) moderationHits.delete(key);
    }
  }

  return true;
}

/**
 * Roblox Open Cloud expects a duration like "3600s", or "-1s" for permanent.
 * It was previously forwarded straight from the request body.
 */
const DURATION_RE = /^(-1|\d{1,9})s$/;

/** Caps for free-text that reaches Roblox: broadcasts render in-game. */
const MAX_MESSAGE_LENGTH = 500;
const MAX_REASON_LENGTH = 400;

/**
 * Errors from Roblox are logged in full but never returned to the browser:
 * upstream bodies can carry universe ids, quota details and key state.
 */
function upstreamFailure(context: string, status: number, body: string) {
  console.error(`Roblox ${context} returned ${status}: ${body}`);
  return NextResponse.json(
    { error: 'Roblox rejected the request. Check the server logs for details.' },
    { status: status >= 500 ? 502 : 400 }
  );
}

// Helper to resolve Roblox Username to UserId
async function resolveUsernameToUserId(username: string): Promise<{ userId: number; resolvedName: string } | null> {
  try {
    const response = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        usernames: [username],
        excludeBannedUsers: false,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Roblox Username API returned status ${response.status}: ${errorText}`);
      return null;
    }

    const result = await response.json();
    if (result && result.data && result.data.length > 0) {
      return {
        userId: result.data[0].id,
        resolvedName: result.data[0].name,
      };
    }
    return null;
  } catch (err) {
    console.error('Error resolving Roblox username:', err);
    return null;
  }
}

export async function GET() {
  try {
    // 1. Authorize Admin (identity comes from the session, not the query string)
    const admin = await checkAdminAuth();
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized. Admins only.' }, { status: 401 });
    }

    const universeId = process.env.ROBLOX_UNIVERSE_ID;
    const apiKey = process.env.ROBLOX_API_KEY;

    if (!universeId || !apiKey) {
      return NextResponse.json({ error: 'Roblox API Key or Universe ID is not configured. Please add ROBLOX_API_KEY and ROBLOX_UNIVERSE_ID to your Vercel Project Environment Variables or local .env.local file.' }, { status: 500 });
    }

    // 2. Fetch User Restrictions from Roblox Open Cloud
    // GET https://apis.roblox.com/cloud/v2/universes/{universe_id}/user-restrictions
    const url = `https://apis.roblox.com/cloud/v2/universes/${universeId}/user-restrictions`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      next: { revalidate: 0 }, // Do not cache
    });

    if (!response.ok) {
      return upstreamFailure('UserRestrictions List API', response.status, await response.text());
    }

    const data = await response.json();
    return NextResponse.json({ data: data.userRestrictions || [] });
  } catch (err: any) {
    console.error('Error in GET User Restrictions API:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // 1. Authorize Admin BEFORE parsing the body (identity comes from the
    //    session, never from the request). `senderName` is deliberately NOT
    //    read from the body: it is taken from the authenticated profile below.
    const admin = await checkAdminAuth();
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized. Admins only.' }, { status: 401 });
    }

    if (!withinRateLimit(admin.id)) {
      return NextResponse.json(
        { error: 'Too many moderation actions. Wait a moment and try again.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { action } = body;

    // `target` is trimmed and interpolated below; anything non-string used to
    // blow up on .trim() and surface as a 500.
    const target = typeof body.target === 'string' ? body.target : '';

    // Free text that ends up in-game or in Roblox's permanent log: bounded here.
    const reason =
      typeof body.reason === 'string' ? body.reason.slice(0, MAX_REASON_LENGTH) : undefined;

    // Duration is forwarded to Open Cloud; only "<digits>s" or "-1s" are valid.
    let duration: string | undefined;
    if (body.duration !== undefined && body.duration !== null && body.duration !== '') {
      if (typeof body.duration !== 'string' || !DURATION_RE.test(body.duration)) {
        return NextResponse.json(
          { error: 'Invalid duration. Use seconds like "3600s", or "-1s" for permanent.' },
          { status: 400 }
        );
      }
      duration = body.duration;
    }

    const universeId = process.env.ROBLOX_UNIVERSE_ID;
    const apiKey = process.env.ROBLOX_API_KEY;

    if (!universeId || !apiKey) {
      return NextResponse.json({ error: 'Roblox API Key or Universe ID is not configured. Please add ROBLOX_API_KEY and ROBLOX_UNIVERSE_ID to your Vercel Project Environment Variables or local .env.local file.' }, { status: 500 });
    }

    // 2. Process Actions
    if (action === 'global_weather') {
      if (!target || target.trim() === '') {
        return NextResponse.json({ error: 'Weather target is required.' }, { status: 400 });
      }

      const url = `https://apis.roblox.com/cloud/v2/universes/${universeId}:publishMessage`;
      const payload = {
        topic: 'ZeroDownModeration',
        message: JSON.stringify({
          action: 'global_weather',
          weather: target.trim(),
          sender: admin.username,
        }),
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        return upstreamFailure('MessagingService API', response.status, await response.text());
      }

      return NextResponse.json({ success: true, message: `Global weather changed to ${target}!` });
    }

    if (action === 'global_message') {
      if (!target || target.trim() === '') {
        return NextResponse.json({ error: 'Message content is required.' }, { status: 400 });
      }

      // Publish Message using Open Cloud MessagingService v2 API
      // POST https://apis.roblox.com/cloud/v2/universes/{universeId}:publishMessage
      const url = `https://apis.roblox.com/cloud/v2/universes/${universeId}:publishMessage`;
      const payload = {
        topic: 'ZeroDownModeration',
        message: JSON.stringify({
          action: 'global_message',
          text: target.slice(0, MAX_MESSAGE_LENGTH),
          sender: admin.username,
        }),
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        return upstreamFailure('MessagingService API', response.status, await response.text());
      }

      return NextResponse.json({ success: true, message: 'Global broadcast sent successfully!' });
    }

    if (action === 'kick') {
      if (!target || target.trim() === '') {
        return NextResponse.json({ error: 'Username or UserId is required.' }, { status: 400 });
      }

      const kickReason = reason || 'Kicked by an administrator.';
      
      // We publish a Kick command via MessagingService so running servers check if the player is present and boot them
      const url = `https://apis.roblox.com/cloud/v2/universes/${universeId}:publishMessage`;
      const payload = {
        topic: 'ZeroDownModeration',
        message: JSON.stringify({
          action: 'kick',
          target: target.trim(),
          reason: kickReason,
        }),
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        return upstreamFailure('MessagingService API', response.status, await response.text());
      }

      return NextResponse.json({ success: true, message: `Kick signal for '${target}' sent successfully!` });
    }

    if (action === 'ban' || action === 'unban') {
      if (!target || target.trim() === '') {
        return NextResponse.json({ error: 'Username or UserId is required to ban/unban.' }, { status: 400 });
      }

      // Step 2a: Resolve Username to UserId if it is not numeric
      let resolvedUserId: number | null = null;
      let displayUsername = target.trim();

      if (/^\d+$/.test(target.trim())) {
        resolvedUserId = parseInt(target.trim(), 10);
      } else {
        const resolved = await resolveUsernameToUserId(target.trim());
        if (!resolved) {
          return NextResponse.json({ error: `Could not find a Roblox player with username '${target}'` }, { status: 404 });
        }
        resolvedUserId = resolved.userId;
        displayUsername = resolved.resolvedName;
      }

      if (!resolvedUserId) {
        return NextResponse.json({ error: 'Failed to resolve UserId.' }, { status: 400 });
      }

      // Step 2b: Apply or Remove Restriction via Cloud v2 PATCH User Restriction API
      // PATCH https://apis.roblox.com/cloud/v2/universes/{universe_id}/user-restrictions/{user_id}
      const url = `https://apis.roblox.com/cloud/v2/universes/${universeId}/user-restrictions/${resolvedUserId}`;
      
      const patchBody = action === 'ban' ? {
        gameJoinRestriction: {
          active: true,
          duration: duration || '-1s', // "-1s" represents permanent ban
          displayReason: reason || 'Banned by an administrator.',
          privateReason: `Banned via ZeroDown Hub by Admin: ${admin.username}`,
          excludeAltAccounts: false,
        },
      } : {
        gameJoinRestriction: {
          active: false,
        },
      };

      const response = await fetch(url, {
        method: 'PATCH',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(patchBody),
      });

      if (!response.ok) {
        return upstreamFailure('User Restrictions PATCH API', response.status, await response.text());
      }

      // If banning, we also publish a MessagingService kick command to instantly evict them if they are in an active game
      if (action === 'ban') {
        try {
          const msgUrl = `https://apis.roblox.com/cloud/v2/universes/${universeId}:publishMessage`;
          await fetch(msgUrl, {
            method: 'POST',
            headers: {
              'x-api-key': apiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              topic: 'ZeroDownModeration',
              message: JSON.stringify({
                action: 'kick',
                target: resolvedUserId.toString(),
                reason: reason || 'Banned by an administrator.',
              }),
            }),
          });
        } catch (e) {
          console.warn('Failed to send immediate kick command after ban:', e);
        }
      }

      return NextResponse.json({
        success: true,
        message: action === 'ban' 
          ? `Successfully banned ${displayUsername} (ID: ${resolvedUserId})!` 
          : `Successfully unbanned ${displayUsername} (ID: ${resolvedUserId})!`,
        resolvedUserId,
        resolvedName: displayUsername,
      });
    }

    return NextResponse.json({ error: `Invalid action: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error('Error in POST Moderation API:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
