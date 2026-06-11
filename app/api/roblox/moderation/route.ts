import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

// Resolve the caller's identity from the session cookie and verify they are an Admin.
// The caller can never assert their own identity via params/body.
async function checkAdminAuth(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data, error } = await supabase
      .from('users')
      .select('role')
      .or(`auth_id.eq.${user.id},id.eq.${user.id}`)
      .maybeSingle();

    if (error || !data) return false;
    return data.role === 'Admin';
  } catch (err) {
    console.error('Error verifying admin authorization:', err);
    return false;
  }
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
    if (!(await checkAdminAuth())) {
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
      const errorText = await response.text();
      console.error(`Roblox UserRestrictions List API returned ${response.status}: ${errorText}`);
      return NextResponse.json({ error: `Failed to fetch restrictions: ${errorText}` }, { status: response.status });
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
    const body = await req.json();
    const { action, target, reason, duration } = body;

    // 1. Authorize Admin (identity comes from the session, not the request body)
    if (!(await checkAdminAuth())) {
      return NextResponse.json({ error: 'Unauthorized. Admins only.' }, { status: 401 });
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
          sender: body.senderName || 'Administrator',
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
        const errorText = await response.text();
        console.error(`Roblox MessagingService API returned ${response.status}: ${errorText}`);
        return NextResponse.json({ error: `Roblox API Error: ${errorText}` }, { status: response.status });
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
          text: target,
          sender: body.senderName || 'Administrator',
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
        const errorText = await response.text();
        console.error(`Roblox MessagingService API returned ${response.status}: ${errorText}`);
        return NextResponse.json({ error: `Roblox API Error: ${errorText}` }, { status: response.status });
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
        const errorText = await response.text();
        console.error(`Roblox MessagingService API returned ${response.status}: ${errorText}`);
        return NextResponse.json({ error: `Roblox API Error: ${errorText}` }, { status: response.status });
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
          privateReason: `Banned via ZeroDown Hub by Admin: ${body.senderName || 'Unknown'}`,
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
        const errorText = await response.text();
        console.error(`Roblox User Restrictions PATCH API returned ${response.status}: ${errorText}`);
        return NextResponse.json({ error: `Roblox API Error: ${errorText}` }, { status: response.status });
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
