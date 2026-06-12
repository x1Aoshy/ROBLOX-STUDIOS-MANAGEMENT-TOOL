import type { SupabaseClient, User } from '@supabase/supabase-js'

/** Home route for each role. Must stay consistent with the guards in proxy.ts */
export const roleHome = (role: string | null | undefined) =>
  role === 'Admin' ? '/admin' : role === 'Tester' ? '/tester' : '/dashboard'

/**
 * Resolve the `users` profile row for an Auth user without ever blowing up the
 * session. The old `.or('auth_id.eq.X,id.eq.X').maybeSingle()` lookup errors
 * out (returns null) when an account has DUPLICATE rows — e.g. one legacy row
 * linked by auth_id plus one created by the Discord callback under the auth
 * uuid — and the page guards then signed the user out: login worked, /admin
 * flashed, and the user landed back on the login screen.
 *
 * Resolution order: auth_id link → row id == auth uuid → metadata custom_id →
 * metadata username. First hit wins; lookup errors are logged, never fatal.
 */
export async function resolveProfile(supabase: SupabaseClient, authUser: User): Promise<any | null> {
  const meta = authUser.user_metadata || {}

  const tryQuery = async (label: string, build: () => any) => {
    try {
      const { data, error } = await build()
      if (error) {
        console.warn(`Profile lookup (${label}) failed:`, error.message)
        return null
      }
      return data && data.length > 0 ? data[0] : null
    } catch (err) {
      console.warn(`Profile lookup (${label}) threw:`, err instanceof Error ? err.message : err)
      return null
    }
  }

  const byAuthId = await tryQuery('auth_id', () =>
    supabase.from('users').select('*').eq('auth_id', authUser.id).limit(1)
  )
  if (byAuthId) return byAuthId

  const byRowId = await tryQuery('row id', () =>
    supabase.from('users').select('*').eq('id', authUser.id).limit(1)
  )
  if (byRowId) return byRowId

  if (meta.custom_id !== undefined && meta.custom_id !== null) {
    const byCustomId = await tryQuery('custom_id', () =>
      supabase.from('users').select('*').eq('id', meta.custom_id).limit(1)
    )
    if (byCustomId) return byCustomId
  }

  if (meta.username) {
    const byUsername = await tryQuery('username', () =>
      supabase.from('users').select('*').ilike('username', meta.username).limit(1)
    )
    if (byUsername) return byUsername
  }

  return null
}

/**
 * proxy.ts guards routes with `user.user_metadata.role`, while the app itself
 * trusts the `users` profile row. If the two diverge (role edited by an admin,
 * legacy migration, account linked to an existing Auth user, stale metadata)
 * the middleware and the pages disagree and bounce the user between routes
 * until they end up signed out ("logs in then gets kicked out").
 *
 * Call this AFTER resolving the profile and BEFORE any role-based redirect so
 * both sides of the guard read the same role. Awaiting matters: the middleware
 * fetches the user from the Auth server, so once updateUser resolves every
 * subsequent navigation sees the fresh role.
 */
export async function syncRoleMetadata(
  supabase: SupabaseClient,
  authUser: User | null | undefined,
  profile: { id?: string | number | null; username?: string | null; role?: string | null } | null | undefined
) {
  if (!authUser || !profile?.role) return

  const meta = authUser.user_metadata || {}
  if (
    meta.role === profile.role &&
    meta.username === profile.username &&
    meta.custom_id === profile.id
  ) {
    return
  }

  // Best effort: never block the login on a metadata write (whether updateUser
  // returns an error or rejects outright, e.g. a network failure), the profile
  // checks in each page still enforce the real role.
  try {
    const { error } = await supabase.auth.updateUser({
      data: { role: profile.role, username: profile.username, custom_id: profile.id },
    })
    if (error) {
      console.warn('Failed to sync auth metadata with profile:', error.message)
    }
  } catch (err) {
    console.warn(
      'Failed to sync auth metadata with profile:',
      err instanceof Error ? err.message : err
    )
  }
}
