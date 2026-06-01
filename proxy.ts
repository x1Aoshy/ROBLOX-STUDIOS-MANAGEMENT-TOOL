import { type NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  // Update session and retrieve current user
  const { response, user } = await updateSession(request)

  const url = request.nextUrl.clone()
  const path = url.pathname

  // 1. Unauthenticated users trying to access protected routes
  if (!user && (path.startsWith('/admin') || path.startsWith('/tester') || path.startsWith('/dashboard'))) {
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  // 2. Authenticated users
  if (user) {
    const role = user.user_metadata?.role

    // Redirect away from login page to respective dashboard
    if (path === '/') {
      if (role === 'Admin') {
        url.pathname = '/admin'
      } else if (role === 'Tester') {
        url.pathname = '/tester'
      } else {
        url.pathname = '/dashboard'
      }
      return NextResponse.redirect(url)
    }

    // Guard `/admin`
    if (path.startsWith('/admin') && role !== 'Admin') {
      url.pathname = role === 'Tester' ? '/tester' : '/dashboard'
      return NextResponse.redirect(url)
    }

    // Guard `/tester`
    if (path.startsWith('/tester') && role !== 'Tester') {
      url.pathname = role === 'Admin' ? '/admin' : '/dashboard'
      return NextResponse.redirect(url)
    }

    // Guard `/dashboard` from Admin or Tester roles
    if (path.startsWith('/dashboard') && (role === 'Admin' || role === 'Tester')) {
      url.pathname = role === 'Admin' ? '/admin' : '/tester'
      return NextResponse.redirect(url)
    }
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for Next.js static assets and media files
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
