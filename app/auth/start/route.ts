import { cookies } from 'next/headers'
import { checkHost, cookieOpts, bridgeName, panelSite, errorResponse, redirect } from '@/lib/server'
import { digest, token } from '@/lib/security'

export async function GET(request: Request) {
  try {
    checkHost(request)
    const verifier = token()
    const jar = await cookies()
    jar.set(bridgeName, verifier, { ...cookieOpts, maxAge: 900 })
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
