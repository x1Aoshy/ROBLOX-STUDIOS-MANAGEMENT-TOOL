import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  if (!code) {
    return NextResponse.redirect(`${origin}/?error=no_code`)
  }

  try {
    const supabase = await createClient()
    
    // 1. Exchange authorization code for a session
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
    if (exchangeError) {
      console.error('Error exchanging code for session:', exchangeError)
      return NextResponse.redirect(`${origin}/?error=session_exchange_failed`)
    }

    // 2. Get current authenticated user
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      console.error('Error fetching authenticated user:', userError)
      return NextResponse.redirect(`${origin}/?error=user_fetch_failed`)
    }

    // 3. Extract user's Discord ID and metadata
    const discordId = 
      user.user_metadata?.provider_id || 
      user.identities?.find((id: any) => id.provider === 'discord')?.id ||
      user.user_metadata?.sub

    if (!discordId) {
      console.error('Discord provider ID not found in user metadata:', user.user_metadata)
      return NextResponse.redirect(`${origin}/?error=no_discord_id`)
    }

    const username = user.user_metadata?.full_name || user.user_metadata?.name || 'Discord User'
    const avatarUrl = user.user_metadata?.avatar_url || ''

    // 4. Validate Discord Environment variables
    const guildId = process.env.DISCORD_GUILD_ID
    const botToken = process.env.DISCORD_BOT_TOKEN
    
    if (!guildId || !botToken) {
      console.error('Missing Discord environment variables (Guild ID or Bot Token)')
      return NextResponse.redirect(`${origin}/?error=missing_server_config`)
    }

    // 5. Fetch guild membership info from Discord API
    const discordUrl = `https://discord.com/api/v10/guilds/${guildId}/members/${discordId}`
    console.log(`Fetching Discord member info from: ${discordUrl}`)
    
    const discordRes = await fetch(discordUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bot ${botToken}`,
        'Content-Type': 'application/json'
      },
      next: { revalidate: 0 } // Bypass Next.js fetch caching
    })

    // If user is not in the Discord server (status 404), sign out and redirect back with error
    if (discordRes.status === 404) {
      console.warn(`User ${discordId} is not in Discord Guild ${guildId}`)
      await supabase.auth.signOut()
      return NextResponse.redirect(`${origin}/?error=not_in_server`)
    }

    if (!discordRes.ok) {
      const errorText = await discordRes.text()
      console.error(`Discord API member fetch returned status ${discordRes.status}: ${errorText}`)
      return NextResponse.redirect(`${origin}/?error=discord_api_error`)
    }

    const memberData = await discordRes.json()
    const roles = memberData.roles || []

    // 6. Priority checking for user roles
    const adminRoleId = process.env.DISCORD_ROLE_ADMIN
    const testerRoleId = process.env.DISCORD_ROLE_TESTER
    const devRoleId = process.env.DISCORD_ROLE_DEV

    let resolvedRole: 'Admin' | 'Tester' | 'Developer' | null = null

    if (adminRoleId && roles.includes(adminRoleId)) {
      resolvedRole = 'Admin'
    } else if (testerRoleId && roles.includes(testerRoleId)) {
      resolvedRole = 'Tester'
    } else if (devRoleId && roles.includes(devRoleId)) {
      resolvedRole = 'Developer'
    }

    // If user is in server but does not have any authorized roles, sign out and redirect back with error
    if (!resolvedRole) {
      console.warn(`User ${discordId} is in server but does not have any authorized roles. Roles list:`, roles)
      await supabase.auth.signOut()
      return NextResponse.redirect(`${origin}/?error=unauthorized_role`)
    }

    // 7. Smart Upsert: Check if user profile already exists
    const { data: existingUser, error: checkError } = await supabase
      .from('users')
      .select('id, username, avatarUrl, role')
      .or(`auth_id.eq.${user.id},id.eq.${user.id}`)
      .maybeSingle()

    if (checkError) {
      console.error('Error querying existing user:', checkError)
      return NextResponse.redirect(`${origin}/?error=database_query_failed`)
    }

    if (existingUser) {
      // User exists: Update ONLY role, auth_id, and email (preserves customized name and avatar)
      const { error: updateError } = await supabase
        .from('users')
        .update({
          auth_id: user.id,
          role: resolvedRole,
          email: user.email
        })
        .eq('id', existingUser.id)

      if (updateError) {
        console.error('Error updating existing user profile:', updateError)
        return NextResponse.redirect(`${origin}/?error=database_sync_failed`)
      }
    } else {
      // User does not exist: Insert new profile row
      const { error: insertError } = await supabase
        .from('users')
        .insert({
          id: user.id,
          auth_id: user.id,
          username,
          avatarUrl,
          role: resolvedRole,
          password: '', // Fallback to satisfy legacy NOT NULL constraint if column hasn't been dropped yet
          email: user.email
        })

      if (insertError) {
        console.error('Error inserting new user profile:', insertError)
        return NextResponse.redirect(`${origin}/?error=database_sync_failed`)
      }
    }

    // 8. Update user metadata in Supabase Auth so middleware/client can retrieve the role synchronously
    await supabase.auth.updateUser({
      data: {
        role: resolvedRole,
        username,
        avatar_url: avatarUrl
      }
    })

    // 9. Redirect to the resolved role dashboard
    let redirectPath = '/dashboard'
    if (resolvedRole === 'Admin') {
      redirectPath = '/admin'
    } else if (resolvedRole === 'Tester') {
      redirectPath = '/tester'
    }

    return NextResponse.redirect(`${origin}${redirectPath}`)
  } catch (err: any) {
    console.error('Unexpected error in auth callback route:', err)
    return NextResponse.redirect(`${origin}/?error=unexpected_callback_error`)
  }
}
