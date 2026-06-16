import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getServiceClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

// Authorize the caller as an Admin using the SESSION cookie (identity is never
// taken from the request body), mirroring app/api/roblox/moderation/route.ts.
async function checkAdminAuth(): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return false

    const { data, error } = await supabase
      .from('users')
      .select('role')
      .or(`auth_id.eq.${user.id},id.eq.${user.id}`)
      .maybeSingle()

    if (error || !data) return false
    return data.role === 'Admin'
  } catch (err) {
    console.error('Error verifying admin authorization:', err)
    return false
  }
}

// Shared guard: resolve the service client and verify admin. Returns either a
// ready response to short-circuit, or the service client to use.
async function guard(): Promise<{ res: NextResponse } | { admin: ReturnType<typeof getServiceClient> }> {
  const admin = getServiceClient()
  if (!admin) {
    // Not configured -> let lib/db.ts fall back to the anon path pre-RLS.
    return { res: NextResponse.json({ error: 'not_configured' }, { status: 503 }) }
  }
  if (!(await checkAdminAuth())) {
    return { res: NextResponse.json({ error: 'Unauthorized. Admins only.' }, { status: 401 }) }
  }
  return { admin }
}

// CREATE user
export async function POST(req: Request) {
  const g = await guard()
  if ('res' in g) return g.res
  const admin = g.admin!

  try {
    const body = await req.json()
    const newUser = body?.user ?? body
    const { data, error } = await admin.from('users').insert([newUser]).select()
    if (error) {
      console.error('admin create user failed:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    const created = data?.[0]
    if (created) delete (created as { password?: string }).password
    return NextResponse.json({ user: created ?? null })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'internal_error' }, { status: 500 })
  }
}

// UPDATE user
export async function PATCH(req: Request) {
  const g = await guard()
  if ('res' in g) return g.res
  const admin = g.admin!

  try {
    const body = await req.json()
    const { id, updates } = body ?? {}
    if (id === undefined || id === null) {
      return NextResponse.json({ error: 'missing_id' }, { status: 400 })
    }
    const { error } = await admin.from('users').update(updates ?? {}).eq('id', id)
    if (error) {
      console.error('admin update user failed:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'internal_error' }, { status: 500 })
  }
}

// DELETE user (and the user's tasks, matching the prior deleteUserDB behavior).
export async function DELETE(req: Request) {
  const g = await guard()
  if ('res' in g) return g.res
  const admin = g.admin!

  try {
    const body = await req.json()
    const { id } = body ?? {}
    if (id === undefined || id === null) {
      return NextResponse.json({ error: 'missing_id' }, { status: 400 })
    }
    await admin.from('tasks').delete().eq('devId', id)
    const { error } = await admin.from('users').delete().eq('id', id)
    if (error) {
      console.error('admin delete user failed:', error.message)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'internal_error' }, { status: 500 })
  }
}
