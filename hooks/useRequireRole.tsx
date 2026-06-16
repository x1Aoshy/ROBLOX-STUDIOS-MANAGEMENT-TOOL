"use client"

import React, { useEffect, useState } from 'react'
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { roleHome, syncRoleMetadata, resolveProfile } from "@/lib/supabase/sync-role"

type ExpectedRole = 'Admin' | 'Tester' | 'Developer'

interface UseRequireRoleResult {
  currentUser: any
  setCurrentUser: React.Dispatch<React.SetStateAction<any>>
  mounted: boolean
}

/**
 * Encapsulates the session-load + role-guard flow that the admin, tester and
 * developer dashboards previously duplicated verbatim:
 *
 *   getUser → resolveProfile → (fallback to user_metadata) → syncRoleMetadata
 *   → role check + redirect via roleHome → setCurrentUser/setMounted.
 *
 * Behaviour matches each page exactly, including the two known divergences:
 *
 *  - Admin/Tester: when the profile row is unreachable AND there is no
 *    `user_metadata.role`, the session is killed (signOut local + '/'). When
 *    metadata authorizes another area, redirect straight to that role's home.
 *    A minimal profile is built only when metadata authorizes THIS area.
 *
 *  - Developer (dashboard): never signs out on missing metadata. If metadata
 *    authorizes Admin/Tester it redirects there; otherwise it builds a minimal
 *    Developer profile (role = metadata.role || 'Developer'). The post-sync
 *    role check only redirects when profile.role is 'Admin' or 'Tester'.
 *
 * Pages keep their own currentTime timer, setEditName and showTutorial. Pass
 * `onResolved` to run page-specific side effects (e.g. setEditName, tutorial)
 * with the resolved profile, exactly where each page used to.
 */
export function useRequireRole(
  expectedRole: ExpectedRole,
  onResolved?: (profile: any) => void
): UseRequireRoleResult {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [currentUser, setCurrentUser] = useState<any>(null)

  useEffect(() => {
    const supabase = createClient()
    const loadUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/')
        return
      }

      // Staged lookup that survives duplicate rows (the old .or().maybeSingle()
      // errored out on duplicates and the guard below signed the user out)
      let profile = await resolveProfile(supabase, user)

      if (!profile) {
        const legacyRole = user.user_metadata?.role
        if (expectedRole === 'Developer') {
          // Dashboard never kills the session on missing metadata.
          if (legacyRole === 'Admin' || legacyRole === 'Tester') {
            // Metadata authorizes another area: go straight to its home instead
            // of bouncing through '/' (the middleware would ping-pong the user)
            router.push(roleHome(legacyRole))
            return
          }
          // Metadata (or absence of it) points at the developer area but the row
          // is unreachable: build a minimal session profile instead of killing
          // the session
          console.warn('Developer profile row unreachable; falling back to auth metadata')
          profile = {
            id: user.user_metadata?.custom_id ?? user.id,
            auth_id: user.id,
            username: user.user_metadata?.username || 'Developer',
            role: legacyRole || 'Developer',
            avatarUrl: user.user_metadata?.avatar_url || null,
          }
        } else {
          if (!legacyRole) {
            // No profile row and no metadata role: nothing authorizes this session
            await supabase.auth.signOut({ scope: 'local' })
            router.push('/')
            return
          }
          if (legacyRole !== expectedRole) {
            // Metadata authorizes another area: go straight to its home instead
            // of bouncing through '/' (the middleware would ping-pong the user)
            router.push(roleHome(legacyRole))
            return
          }
          // Metadata authorizes this area but the row is unreachable: build a
          // minimal session profile instead of killing the session
          console.warn(`${expectedRole} profile row unreachable; falling back to auth metadata`)
          profile = {
            id: user.user_metadata?.custom_id ?? user.id,
            auth_id: user.id,
            username: user.user_metadata?.username || expectedRole,
            role: expectedRole,
            avatarUrl: user.user_metadata?.avatar_url || null,
          }
        }
      }

      // The profile row is the source of truth. Align auth metadata (used by
      // proxy.ts) BEFORE any redirect so both guards agree on the role.
      await syncRoleMetadata(supabase, user, profile)

      if (expectedRole === 'Developer') {
        if (profile.role === 'Admin' || profile.role === 'Tester') {
          // Redirect straight to the correct role home; '/' would let the
          // middleware bounce the user back here on stale metadata
          router.push(roleHome(profile.role))
          return
        }
      } else if (profile.role !== expectedRole) {
        // Redirect straight to the correct role home; '/' would let the
        // middleware bounce the user back here on stale metadata
        router.push(roleHome(profile.role))
        return
      }

      setCurrentUser(profile)
      onResolved?.(profile)
      setMounted(true)
    }
    loadUser()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router])

  return { currentUser, setCurrentUser, mounted }
}
