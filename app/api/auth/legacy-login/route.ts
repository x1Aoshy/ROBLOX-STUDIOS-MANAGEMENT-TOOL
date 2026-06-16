import { NextResponse } from 'next/server'
import { getServiceClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

// Server-side verification of the LEGACY plaintext credential. This replaces the
// `supabase.from('users').select('*').eq('password', ...)` that previously ran in
// the browser (SECURITY.md #1): the password column is never sent to the client,
// the comparison happens on the server with the service-role key, and only
// non-sensitive profile fields are returned.
export async function POST(req: Request) {
  let body: { username?: unknown; password?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  }

  const username = typeof body.username === 'string' ? body.username.trim() : ''
  const password = typeof body.password === 'string' ? body.password.trim() : ''

  if (!username || !password) {
    return NextResponse.json({ error: 'missing_credentials' }, { status: 400 })
  }

  // Degrade gracefully when the service role key isn't configured. The caller
  // (app/page.tsx) treats 503 not_configured as "fall back to the current
  // client path" so nothing breaks before the operator sets the key.
  const admin = getServiceClient()
  if (!admin) {
    return NextResponse.json({ error: 'not_configured' }, { status: 503 })
  }

  try {
    // Case-insensitive username match, then a server-side password comparison.
    const { data: rows, error } = await admin
      .from('users')
      .select('*')
      .ilike('username', username)
      .limit(2)

    if (error) {
      console.error('legacy-login lookup failed:', error.message)
      return NextResponse.json({ error: 'lookup_failed' }, { status: 500 })
    }

    const match = (rows || []).find((u: { password?: string | null }) => u.password === password)
    if (!match) {
      return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 })
    }

    // Return ONLY non-sensitive profile fields — never the password column.
    const { password: _pw, ...safe } = match
    return NextResponse.json({ user: safe })
  } catch (err: any) {
    console.error('legacy-login error:', err?.message || err)
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }
}
