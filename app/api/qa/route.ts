import { IssueError, readBody, parseAction } from '@/lib/input'
import {
  client,
  priorAccess,
  rememberAccess,
  open,
  forget,
  revoke,
  session,
  rpc,
  bugSite,
  privateHeaders,
  origin,
  errorResponse,
} from '@/lib/server'
import { token, digest, storePassword, matchesPassword, screenshot } from '@/lib/security'
import { filesForStorage } from '@/lib/evidence'

export const runtime = 'nodejs'
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { ...privateHeaders, 'X-GB-Time': String(Date.now()) } })
export async function POST(request: Request) {
  try {
    origin(request)
    const input = parseAction(await readBody(request, 4_100_000))
    if (input.action === 'login') {
      const lookup = await rpc('lookup', { source: client(request), username: input.username })
      if (!(await matchesPassword(lookup.digest, input.password)) || !lookup.id)
        throw new IssueError('Check your username and password or ask an admin for a new invite.', 401)
      return json(await open('login', { id: lookup.id, digest: lookup.digest }))
    }
    if (input.action === 'activate') {
      const code = digest(input.code)
      const check = await rpc('preflight', { source: client(request), code })
      if (!check.allowed) throw new IssueError('Request a new invite from your admin.')
      return json(await open('activate', { code, digest: await storePassword(input.password) }))
    }
    if (input.action === 'logout') {
      const current = await session().catch(() => null)
      if (current) await revoke(current)
      await forget()
      return json({ viewer: null })
    }
    if (input.action === 'me') {
      try {
        const result = await rpc('me', { session: await session() })
        if (result.viewer) await rememberAccess(result.viewer.role)
        return json(result)
      } catch (error) {
        if (!(error instanceof IssueError) || error.status !== 401) throw error
        const prior = await priorAccess()
        const expired = prior === 'staff' || prior === 'tester'
        return json(
          { error: expired ? 'You were signed out. Log in again.' : 'Sign in to continue.', prior },
          401,
        )
      }
    }
    const sid = await session()
    if (input.action === 'changePassword') {
      const { viewer } = await rpc('me', { session: sid })
      if (viewer?.role !== 'Tester')
        throw new IssueError('Only testers can change their bug panel password.', 403)
      if (input.password === input.currentPassword) throw new IssueError('Choose a different password.')
      const lookup = await rpc('lookup', { source: client(request), username: viewer.username })
      if (
        lookup.id !== viewer.id ||
        !lookup.digest ||
        !(await matchesPassword(lookup.digest, input.currentPassword))
      )
        throw new IssueError('Check your current password.')
      const { changed } = await rpc('tester-password', {
        session: sid,
        previous: lookup.digest,
        replacement: await storePassword(input.password),
      })
      if (!changed) throw new IssueError('Password update unavailable. Please try again.', 503)
      await forget()
      return json({ changed: true })
    }
    if (input.action === 'invite' || input.action === 'reissue') {
      const invite = token()
      const params = input.action === 'invite' ? { username: input.username } : { id: input.id }
      const roster = await rpc(input.action, { ...params, session: sid, code: digest(invite) })
      return json({ ...roster, invite: bugSite + '/#invite=' + invite })
    }
    const { action, ...args } = input
    if (input.action === 'create' || input.action === 'comment') {
      const item = input.action === 'create' ? input.report : input
      if (item.evidence) {
        await rpc('me', { session: sid })
        if (Array.isArray(item.evidence)) {
          const files = await filesForStorage(item.evidence)
          const payload =
            input.action === 'create'
              ? { report: { ...input.report, evidence: undefined } }
              : { id: input.id, note: input.note }
          return json(await rpc(input.action, { ...payload, files, session: sid }))
        }
        const image = await screenshot(item.evidence)
        if (input.action === 'create')
          return json(
            await rpc('create', {
              report: { ...input.report, evidence: undefined },
              image,
              session: sid,
            }),
          )
        return json(await rpc('comment', { id: input.id, note: input.note, image, session: sid }))
      }
    }
    return json(await rpc(action, { ...args, session: sid }))
  } catch (error) {
    return errorResponse(error)
  }
}
