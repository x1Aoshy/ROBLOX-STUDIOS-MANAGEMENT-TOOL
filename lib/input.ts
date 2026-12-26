import { z } from 'zod'
import { games, priorities, kinds, platforms, statuses } from './model'

const short = z.string().trim()
const game = short.refine((i) => games.some((g) => g.id === i))
const id = z.number().int().positive().max(2147483647)
const user = short.regex(/^[a-zA-Z0-9_.-]{2,32}$/)
const password = z
  .string()
  .min(12)
  .max(128)
  .refine((s) => s.trim().length >= 12 && !s.includes('\0'))
const plain = short.min(1)
const detail = short.max(2000)
const legacyImage = z.string().max(2_800_000).startsWith('data:image/')
const file = z
  .string()
  .max(3_466_720)
  .regex(/^data:(?:image\/(?:png|webp|jpeg)|video\/(?:mp4|webm));base64,/)
const evidence = z
  .union([
    legacyImage,
    z
      .array(file)
      .min(1)
      .max(4)
      .refine((files) => files.filter((item) => item.startsWith('data:video/')).length <= 1),
  ])
  .optional()
const caseId = { id }
const status = z.enum(statuses)
const kind = z.enum(kinds)
const priority = z.enum(priorities)
export const secret = z.string().regex(/^[a-f0-9]{64}$/)
const filters = z.strictObject({
  q: short.max(100).optional(),
  game: game.optional(),
  status: status.optional(),
  kind: kind.optional(),
  priority: priority.optional(),
  mine: z.enum(['assigned', 'reported']).optional(),
  order: z.enum(['recent', 'oldest', 'priority']).optional(),
  page: z.number().int().min(0).max(20000),
})
const report = z.strictObject({
  game,
  kind,
  platform: z.enum(platforms),
  priority,
  title: short.min(3).max(140),
  description: short.min(5).max(4000),
  steps: detail,
  expected: detail,
  actual: detail,
  build: short.max(60),
  evidence,
})
const playtests = { action: z.literal('playtests'), game }
const playtestRequest = z.discriminatedUnion('op', [
  z.strictObject({ ...playtests, op: z.literal('list') }),
  z.strictObject({ ...playtests, op: z.enum(['link', 'unlink']), release: z.uuid(), ticket: id }),
  z.strictObject({
    ...playtests,
    op: z.literal('schedule'),
    release: z.uuid(),
    name: short.min(3).max(80),
    goal: short.min(5).max(1000),
    startsAt: z.iso.datetime({ offset: true }),
    testers: z
      .array(z.uuid())
      .min(1)
      .max(32)
      .refine((ids) => new Set(ids).size === ids.length),
  }),
  z.strictObject({ ...playtests, op: z.literal('close'), sessionId: z.uuid() }),
  z
    .strictObject({
      ...playtests,
      op: z.literal('result'),
      sessionId: z.uuid(),
      verdict: z.enum(['pass', 'fail']),
      note: short.max(1000),
    })
    .refine((v) => v.verdict === 'pass' || v.note.length >= 3),
])
export const command = z.discriminatedUnion('action', [
  playtestRequest,
  z.strictObject({ action: z.literal('similar'), game, title: short.min(3).max(140) }),
  z.strictObject({
    action: z.literal('history'),
    tester: z.uuid().optional(),
    game: game.optional(),
    page: z.number().int().min(0).max(100000),
  }),
  z
    .strictObject({ action: z.literal('notices'), id: id.optional(), all: z.literal(true).optional() })
    .refine((v) => !v.all || !v.id),
  z.strictObject({ action: z.enum(['me', 'team', 'logout', 'archive']) }),
  z.strictObject({ action: z.literal('insights'), game: game.optional() }),
  z.strictObject({
    action: z.literal('migrate'),
    ref: short.regex(/^(?:bug_reports|tasks):[1-9]\d{0,18}$/),
    game,
    title: short.min(3).max(140),
    description: short.min(5).max(4000),
  }),
  z.strictObject({ action: z.literal('activate'), code: secret, password }),
  z.strictObject({
    action: z.literal('changePassword'),
    currentPassword: z.string().min(1).max(128),
    password,
  }),
  z.strictObject({ action: z.literal('login'), username: user, password: z.string().min(1).max(128) }),
  z.strictObject({ action: z.literal('invite'), username: user }),
  z.strictObject({ action: z.enum(['reissue', 'disable']), id: z.uuid() }),
  z.strictObject({ action: z.literal('list'), filters }),
  z.strictObject({ action: z.literal('read'), ...caseId }),
  z.strictObject({ action: z.literal('create'), report }),
  z.strictObject({ action: z.literal('comment'), ...caseId, note: plain.max(2000), evidence }),
  z.strictObject({
    action: z.literal('change'),
    ...caseId,
    version: id,
    status: status.optional(),
    priority: priority.optional(),
    assignee: z.uuid().nullable().optional(),
    dueDate: z.iso.date().nullable().optional(),
    note: short.max(500).optional(),
  }),
  z.strictObject({
    action: z.literal('vote'),
    ...caseId,
    round: id,
    verdict: z.enum(['pass', 'fail']),
    note: short.max(500),
  }),
  z.strictObject({ action: z.literal('chat'), game, before: id.optional() }),
  z.strictObject({ action: z.literal('post'), game, note: plain.max(1500) }),
])

export class IssueError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message)
  }
}
export async function readBody(req: Request, max = 3_000_000) {
  const length = req.headers.get('content-length')
  if (!req.body || Number(length) > max) throw new IssueError('Request too large.', 413)
  const stream = req.body.getReader()
  let bytes = 0
  const pieces: Uint8Array[] = []
  try {
    while (true) {
      const { value, done } = await stream.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > max) {
        void stream.cancel().catch(() => {})
        throw new IssueError('Request too large.', 413)
      }
      pieces.push(value)
    }
  } finally {
    stream.releaseLock()
  }
  if (!bytes || (length !== null && bytes !== Number(length)))
    throw new IssueError('Invalid request length.')
  return Buffer.concat(pieces).toString('utf8')
}
export function parseAction(body: string) {
  try {
    const parsed = command.safeParse(
      JSON.parse(body, (key, value: unknown) => {
        if (key.includes('\0') || (typeof value === 'string' && value.includes('\0'))) throw new Error()
        return value
      }),
    )
    if (parsed.success) return parsed.data
  } catch {}
  throw new IssueError('Check the fields and try again.')
}
