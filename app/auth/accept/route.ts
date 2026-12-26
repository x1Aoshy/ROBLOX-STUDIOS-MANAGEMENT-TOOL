import { safeDestination } from '@/lib/destination'
import { cookies } from 'next/headers'
import {
  origin,
  cookieOpts,
  bridgeName,
  bridgeCookie,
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
  try {
    const body = new URLSearchParams(await readBody(request, 230))
    const code = body.get('code')
    const challenge = body.get('challenge')
    const expired = () => redirect(bugSite + '/?auth=expired')
    if (
      !code ||
      !secret.safeParse(code).success ||
      (challenge !== null && !secret.safeParse(challenge).success)
    )
      return expired()
    // A page already open during deployment may still send only code.
    // In that case there must be exactly one candidate in this browser.
    const candidates = jar
      .getAll()
      .filter(({ name }) => name === bridgeName || name.startsWith(bridgeName + '-'))
    const pending = challenge
      ? (candidates.find(({ name }) => name === bridgeCookie(challenge)) ?? jar.get(bridgeName))
      : candidates.length === 1
        ? candidates[0]
        : undefined
    if (!pending) return expired()
    const [verifier, destination] = pending.value.split('~')
    if (!secret.safeParse(verifier).success || (challenge && digest(verifier) !== challenge))
      return expired()
    jar.set(pending.name, '', { ...cookieOpts, maxAge: 0 })
    await open('accept', { code: digest(code), challenge: digest(verifier) })
    return redirect(bugSite + '/' + safeDestination('#' + destination))
  } catch {
    return redirect(bugSite + '/?auth=failed')
  }
}
