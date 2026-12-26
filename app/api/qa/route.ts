import { IssueError, readBody, parseAction } from '@/lib/input'
import {
  client,
  open,
  forget,
  session,
  rpc,
  bugSite,
  privateHeaders,
  origin,
  errorResponse,
} from '@/lib/server'
import { token, digest, storePassword, matchesPassword, screenshot } from '@/lib/security'

export const runtime = 'nodejs'
const json = (data: unknown) => Response.json(data, { headers: privateHeaders })
export async function POST(request: Request) {
  try {
    origin(request)
    const input = parseAction(await readBody(request))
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
      if (current) await rpc('logout', { session: current })
      await forget()
      return json({ viewer: null })
    }
    const sid = await session()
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
