import { cookies } from 'next/headers'
import {
  origin,
  cookieOpts,
  bridgeName,
  bugSite,
  panelSite,
  open,
  errorResponse,
  redirect,
} from '@/lib/server'
import { digest } from '@/lib/security'
import { readBody, secret } from '@/lib/input'

export async function POST(request: Request) {
  try {
    origin(request, panelSite, 'application/x-www-form-urlencoded')
  } catch (e) {
    return errorResponse(e)
  }
  const jar = await cookies()
  const verifier = jar.get(bridgeName)?.value
  jar.set(bridgeName, '', { ...cookieOpts, maxAge: 0 })
  try {
    const code = new URLSearchParams(await readBody(request, 230)).get('code')
    if (!code || !verifier || !secret.safeParse(code).success || !secret.safeParse(verifier).success)
      return redirect(bugSite + '/?auth=expired')
    await open('accept', { code: digest(code), challenge: digest(verifier) })
    return redirect(bugSite + '/')
  } catch {
    return redirect(bugSite + '/?auth=failed')
  }
}
