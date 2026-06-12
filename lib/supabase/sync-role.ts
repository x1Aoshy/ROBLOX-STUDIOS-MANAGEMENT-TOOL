import type { SupabaseClient, User } from '@supabase/supabase-js'

/** Home route for each role. Must stay consistent with the guards in proxy.ts */
export const roleHome = (role: string | null | undefined) =>
  role === 'Admin' ? '/admin' : role === 'Tester' ? '/tester' : '/dashboard'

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
