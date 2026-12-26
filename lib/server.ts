import 'server-only'
import { cookies } from 'next/headers'
import { createHmac } from 'node:crypto'
import { IssueError, secret } from './input'
import { digest, token } from './security'
import type { Reply } from './model'

export const local = process.env.NODE_ENV === 'development'
export const bugSite = local ? 'http://127.0.0.1:3070' : 'https://bugs.gobigstudios.org'
export const panelSite = local ? 'http://127.0.0.1:3000' : 'https://panel.gobigstudios.org'
const accessHint = local ? 'gb-qa-seen-dev' : '__Host-gb-qa-seen'
const cookieName = local ? 'gb-qa-dev' : '__Host-gb-qa'
export const bridgeName = local ? 'gb-qa-state-dev' : '__Host-gb-qa-state'
export const bridgeCookie = (challenge: string) => bridgeName + '-' + challenge.slice(0, 24)
export const cookieOpts = { path: '/', httpOnly: true, secure: !local, sameSite: 'lax' as const }
export const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  Vary: 'Cookie',
}
export function checkHost(request: Request) {
  if (new URL(bugSite).host !== request.headers.get('host'))
    throw new IssueError('Open the studio bug panel to continue.', 403)
}
export function origin(request: Request, from = bugSite, type = 'application/json') {
  checkHost(request)
  const h = request.headers
  if (
    h.get('origin') !== from ||
    h.get('content-type')?.split(';')[0] !== type ||
    (from === bugSite && h.has('sec-fetch-site') && h.get('sec-fetch-site') !== 'same-origin')
  )
    throw new IssueError('Open the bug panel and retry.', 403)
}
function gateway() {
  const key = process.env.GOBIG_QA_GATEWAY
  if (!key || !secret.safeParse(key).success)
    throw new IssueError('Studio access is temporarily offline.', 503)
  return key
}
export function client(req: Request) {
  const h = req.headers
  const ip =
    (process.env.VERCEL ? h.get('x-vercel-forwarded-for') : h.get('x-forwarded-for'))
      ?.split(',')[0]
      .trim()
      .slice(0, 64) ?? 'local'
  return createHmac('sha256', gateway())
    .update('client:' + ip)
    .digest('hex')
}
type Internal = Reply & {
  digest?: string
  id?: string
  allowed?: boolean
  image?: string
  data?: string
  mime?: 'video/mp4' | 'video/webm' | 'image/webp'
  status?: number
}
export async function rpc(cmd: string, args: object): Promise<Internal> {
  const url = process.env.GOBIG_DATA_URL
  const apikey = process.env.GOBIG_DATA_KEY
  if (
    !url ||
    !apikey ||
    !(
      /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
      (local && /^http:\/\/127\.0\.0\.1:\d+$/.test(url))
    )
  )
    throw new IssueError('Could not connect to the QA workspace.', 503)
  const r = await fetch(url + '/rest/v1/rpc/gobig_qa_request', {
    method: 'POST',
    headers: { apikey, 'Content-Type': 'application/json', 'x-gobig-qa': gateway() },
    body: JSON.stringify({ cmd, args }),
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) {
    if (data?.code === 'P0025')
      throw new IssueError('Daily screenshot limit reached. Try again without the image.', 429)
    throw new IssueError('The workspace could not complete that request. Try again shortly.', 503)
  }
  if (data.error) throw new IssueError(data.error, data.status || 400)
  return data
}
export async function session() {
  const value = (await cookies()).get(cookieName)?.value
  if (!value || !secret.safeParse(value).success) throw new IssueError('Sign in to continue.', 401)
  return digest(value)
}
// A non-authorizing display hint distinguishes a fresh visit, a deliberate
// logout, and a missing/expired credential. Testers are never auto-switched.
type AccessHint = 'staff' | 'tester' | 'out' | 'tester-out'
export async function priorAccess(): Promise<AccessHint | undefined> {
  const jar = await cookies()
  const value = jar.get(accessHint)?.value
  if (value === 'staff' || value === 'tester' || value === 'out' || value === 'tester-out') return value
  if (jar.has(cookieName)) return 'staff'
}
export async function rememberAccess(role: string) {
  const jar = await cookies()
  const hint = role === 'Tester' ? 'tester' : 'staff'
  if (jar.get(accessHint)?.value !== hint)
    jar.set(accessHint, hint, { ...cookieOpts, maxAge: 30 * 86400 })
}
// Revocation is idempotent, including if a different tab or the expiry timer
// already revoked this exact credential. Other errors still fail closed.
export async function revoke(session: string) {
  try {
    await rpc('logout', { session })
  } catch (error) {
    if (!(error instanceof IssueError) || error.status !== 401) throw error
  }
}
export async function forget() {
  const jar = await cookies()
  const tester = jar.get(accessHint)?.value?.startsWith('tester')
  jar.set(accessHint, tester ? 'tester-out' : 'out', { ...cookieOpts, maxAge: 30 * 86400 })
  jar.set(cookieName, '', { ...cookieOpts, maxAge: 0 })
}
export async function open(cmd: 'accept' | 'login' | 'activate', args: object) {
  const raw = token()
  const { viewer, members } = await rpc(cmd, { ...args, session: digest(raw) })
  if (!viewer) throw new IssueError('Sign in to continue.', 401)
  const remaining = Math.floor((Date.parse(viewer.expires) - Date.now()) / 1000)
  if (!(remaining > 0)) throw new IssueError('Your session has expired.', 401)
  const jar = await cookies()
  const previous = jar.get(cookieName)?.value
  if (previous && secret.safeParse(previous).success) await revoke(digest(previous))
  jar.set(cookieName, raw, { ...cookieOpts, maxAge: Math.min(43200, remaining) })
  await rememberAccess(viewer.role)
  return { viewer, members }
}
export function errorResponse(e: unknown) {
  const known = e instanceof IssueError
  return Response.json(
    { error: known ? e.message : 'The workspace is temporarily unavailable. Try again shortly.' },
    { status: known ? e.status : 503, headers: privateHeaders },
  )
}
export function redirect(path: string) {
  return new Response(null, { status: 303, headers: { Location: path, ...privateHeaders } })
}
