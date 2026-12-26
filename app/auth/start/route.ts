import { dashboardDestination } from '@/lib/destination'
import { cookies } from 'next/headers'
import {
  checkHost,
  cookieOpts,
  bridgeName,
  bridgeCookie,
  panelSite,
  errorResponse,
  redirect,
} from '@/lib/server'
import { digest, token } from '@/lib/security'

export async function GET(request: Request) {
  try {
    checkHost(request)
    const verifier = token()
    const jar = await cookies()
    const params = new URL(request.url).searchParams
    const destination = dashboardDestination(params)
    const challenge = digest(verifier)
    // Each tab owns a separate verifier. Bound the number left behind by
    // abandoned sign-ins and let each entry expire after 15 minutes.
    const pending = jar.getAll().filter(({ name }) => name.startsWith(bridgeName + '-'))
    for (const item of pending.slice(0, Math.max(0, pending.length - 5)))
      jar.set(item.name, '', { ...cookieOpts, maxAge: 0 })
    jar.set(bridgeCookie(challenge), verifier + (destination ? '~' + destination.slice(1) : ''), {
      ...cookieOpts,
      maxAge: 900,
    })
    return redirect(
      panelSite +
        (process.env.NODE_ENV === 'development' ? '/dashboard' : '/') +
        '#bugs=' +
        challenge +
        (params.get('method') === 'zoho' ? '&method=zoho' : ''),
    )
  } catch (error) {
    return errorResponse(error)
  }
}
