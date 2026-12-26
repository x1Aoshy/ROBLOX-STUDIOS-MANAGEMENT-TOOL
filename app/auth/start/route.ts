import { dashboardDestination } from '@/lib/destination'
import { cookies } from 'next/headers'
import { checkHost, cookieOpts, bridgeName, panelSite, errorResponse, redirect } from '@/lib/server'
import { digest, token } from '@/lib/security'

export async function GET(request: Request) {
  try {
    checkHost(request)
    const verifier = token()
    const jar = await cookies()
    const destination = dashboardDestination(new URL(request.url).searchParams)
    jar.set(bridgeName, verifier + (destination ? '~' + destination.slice(1) : ''), {
      ...cookieOpts,
      maxAge: 900,
    })
    return redirect(
      panelSite +
        (process.env.NODE_ENV === 'development' ? '/dashboard' : '/') +
        '#bugs=' +
        digest(verifier),
    )
  } catch (error) {
    return errorResponse(error)
  }
}
