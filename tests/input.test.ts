import test from 'node:test'
import assert from 'node:assert/strict'
import { IssueError, parseAction, readBody, secret } from '../lib/input'
import { games, kinds, platforms, priorities, statuses, type RequestAction } from '../lib/model'

const game = games[0].id
const uid = '00000000-0000-4000-8000-000000000001'
const code = 'a1'.repeat(32)
const password = '  12 spaces count only inside  '
const report = {
  game,
  kind: 'Bug',
  priority: 'High',
  platform: 'Mobile',
  title: 'Button overlaps',
  description: 'On narrow displays',
  steps: 'Open shop',
  expected: 'Visible',
  actual: 'Overlaps',
  build: '1.5',
} as const
const rejected = (status: number) => (error: unknown) =>
  error instanceof IssueError && error.status === status
const parse = (input: unknown) => parseAction(JSON.stringify(input))
function invalid(...inputs: unknown[]) {
  for (const input of inputs) assert.throws(() => parse(input), rejected(400))
}

test('all client actions round-trip, including explicit resets, limits and page zero', () => {
  const actions: RequestAction[] = [
    { action: 'me' },
    { action: 'team' },
    { action: 'logout' },
    { action: 'invite', username: 'My_test.1-user' },
    { action: 'disable', id: uid },
    { action: 'reissue', id: uid },
    { action: 'login', username: 'AB', password },
    { action: 'activate', code, password },
    { action: 'changePassword', currentPassword: 'old test password', password },
    { action: 'list', filters: { page: 0 } },
    {
      action: 'list',
      filters: {
        page: 20000,
        q: '#GB-5',
        game,
        status: 'Ready for QA',
        mine: 'assigned',
        kind: 'Task',
        priority: 'Critical',
        order: 'priority',
      },
    },
    { action: 'read', id: 2147483647 },
    { action: 'create', report },
    { action: 'comment', id: 1, note: 'Reproduced', evidence: 'data:image/jpeg;base64,AAAA' },
    {
      action: 'change',
      id: 1,
      version: 1,
      assignee: uid,
      status: 'In progress',
      priority: 'Low',
      dueDate: '2028-02-29',
    },
    { action: 'change', id: 1, version: 2, assignee: null, dueDate: null },
    { action: 'vote', id: 1, round: 2, verdict: 'pass', note: '' },
    { action: 'vote', id: 1, round: 3, verdict: 'fail', note: 'Still clipped' },
    { action: 'post', game, note: 'Hello' },
    { action: 'chat', game, before: 1 },
  ]
  for (const action of actions) assert.deepEqual(parse(action), action)
  for (const { id } of games)
    assert.deepEqual(parse({ action: 'chat', game: id }), { action: 'chat', game: id })
  for (const [field, values] of Object.entries({
    kind: kinds,
    platform: platforms,
    priority: priorities,
  })) {
    for (const value of values)
      assert.doesNotThrow(() => parse({ action: 'create', report: { ...report, [field]: value } }))
  }
  for (const status of statuses)
    assert.doesNotThrow(() => parse({ action: 'change', id: 1, version: 1, status }))
})

test('trims user input, preserves passwords and prevents malformed activation or account identifiers', () => {
  assert.deepEqual(parse({ action: 'login', username: '  User_1 ', password }), {
    action: 'login',
    username: 'User_1',
    password,
  })
  assert.deepEqual(parse({ action: 'post', game, note: '  testing 🎮  ' }), {
    action: 'post',
    game,
    note: 'testing 🎮',
  })
  for (const username of ['ab', 'A'.repeat(32), 'Test_user-2.0']) {
    assert.deepEqual(parse({ action: 'invite', username }), { action: 'invite', username })
  }
  for (const username of ['', 'a', 'x'.repeat(33), 'A B', 'a@b.co', 'a/b', 'éé']) {
    invalid({ action: 'invite', username }, { action: 'login', username, password })
  }
  for (const value of [code.slice(1), code + 'a', code.toUpperCase(), 'g'.repeat(64), ' ' + code]) {
    assert.equal(secret.safeParse(value).success, false)
    invalid({ action: 'activate', code: value, password })
  }
  for (const value of ['123456789012', 'x'.repeat(128), password]) {
    assert.deepEqual(parse({ action: 'activate', code, password: value }), {
      action: 'activate',
      code,
      password: value,
    })
  }
  for (const value of [
    'x'.repeat(11),
    'x'.repeat(129),
    ' short with   ',
    ' '.repeat(50),
    'abc\0defghijklmnop',
  ]) {
    invalid({ action: 'activate', code, password: value })
  }
  invalid(
    { action: 'login', username: 'Test', password: '' },
    { action: 'login', username: 'Test', password: 'x'.repeat(129) },
  )
  for (const id of [1, '123', 'not-a-uuid', null])
    invalid({ action: 'disable', id }, { action: 'reissue', id })
})

test('public commands cannot supply backend-only actions, identities, digests or hidden filters', () => {
  for (const action of ['accept', 'lookup', 'preflight', 'evidence', 'send', 'setRole'])
    invalid({ action })
  for (const field of ['session', 'role', 'admin', 'digest', 'source', 'viewer', 'email', 'userId']) {
    invalid({ action: 'me', [field]: 'value' }, { action: 'invite', username: 'Test', [field]: 'value' })
  }
  invalid(
    { action: 'login', username: 'Tester', password, role: 'Admin' },
    { action: 'activate', code, password, digest: 'fake' },
    { action: 'comment', id: 1, note: 'message', image: 'unprocessed' },
    { action: 'change', id: 1, version: 1, reporter: uid },
    { action: 'vote', id: 1, round: 1, verdict: 'pass', note: '', voter: uid },
    { action: 'post', game, note: 'hello', actor: uid },
    { action: 'list', filters: { page: 0, includePrivate: true } },
  )
  for (const extra of [
    { assignee: uid },
    { reporter: uid },
    { status: 'Done' },
    { image: 'raw' },
    { version: 2 },
  ]) {
    invalid({ action: 'create', report: { ...report, ...extra } })
  }
})

test('IDs, QA rounds, optimistic versions, valid dates and allowlisted filters are strict', () => {
  for (const id of [-1, 0, 1.1, 2147483648, '1', null]) {
    invalid(
      { action: 'read', id },
      { action: 'chat', game, before: id },
      { action: 'change', id: 1, version: id, status: 'Open' },
      { action: 'vote', id: 1, round: id, verdict: 'pass', note: '' },
    )
  }
  for (const game of ['0', 'not-a-game', Number(games[0].id), '']) {
    invalid(
      { action: 'chat', game },
      { action: 'post', game, note: 'message' },
      { action: 'create', report: { ...report, game } },
      { action: 'list', filters: { page: 0, game } },
    )
  }
  for (const filters of [
    {},
    { page: -1 },
    { page: 0.5 },
    { page: 20001 },
    { page: '0' },
    { page: 0, q: 'x'.repeat(101) },
    { page: 0, order: 'unsupported' },
    { page: 0, mine: uid },
    { page: 0, status: 'Closed' },
    { page: 0, kind: 'Other' },
    { page: 0, priority: 'Highest' },
  ]) {
    invalid({ action: 'list', filters })
  }
  for (const patch of [
    { status: 'Closed' },
    { assignee: 'someone' },
    { priority: 1 },
    { dueDate: '2026-02-29' },
    { dueDate: '12/30/2026' },
    { note: 'x'.repeat(501) },
  ]) {
    invalid({ action: 'change', id: 1, version: 1, ...patch })
  }
  invalid(
    { action: 'vote', id: 1, round: 1, verdict: 'skip', note: '' },
    { action: 'vote', id: 1, round: 1, verdict: 'fail', note: 'x'.repeat(501) },
  )
})

test('report, comment, evidence and chat limits apply after trimming', () => {
  for (const [field, max] of Object.entries({
    title: 140,
    description: 4000,
    steps: 2000,
    actual: 2000,
    expected: 2000,
    build: 60,
  })) {
    assert.doesNotThrow(() =>
      parse({ action: 'create', report: { ...report, [field]: 'x'.repeat(max) } }),
    )
    invalid({ action: 'create', report: { ...report, [field]: 'x'.repeat(max + 1) } })
  }
  for (const patch of [
    { title: ' a ' },
    { description: ' abc ' },
    { kind: 'Other' },
    { priority: 'highest' },
    { platform: 'Phone' },
  ]) {
    invalid({ action: 'create', report: { ...report, ...patch } })
  }
  for (const evidence of [
    'https://example.invalid/image.png',
    'data:text/plain,example',
    'data:image/png;base64,' + 'A'.repeat(2800000),
  ]) {
    invalid(
      { action: 'create', report: { ...report, evidence } },
      { action: 'comment', id: 1, note: 'valid', evidence },
    )
  }
  for (const [base, max] of [
    [{ action: 'post', game }, 1500],
    [{ action: 'comment', id: 1 }, 2000],
  ] as const) {
    const note = 'x'.repeat(max)
    assert.deepEqual(parse({ ...base, note: ' ' + note + ' ' }), { ...base, note })
    invalid({ ...base, note: '  ' }, { ...base, note: note + 'x' }, { ...base, note: 'broken\0value' })
  }
  for (const body of ['', 'null', '{}', '[]', 'not json', '{"action":'])
    assert.throws(() => parseAction(body), rejected(400))
})

// In-memory streams deliberately split the UTF-8 sequence of a single emoji.
function request(parts: Uint8Array[], length?: string, cancel?: () => void) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      if (!cancel) controller.close()
    },
    cancel,
  })
  const init: RequestInit & { duplex: 'half' } = {
    method: 'POST',
    body,
    duplex: 'half',
    headers: length === undefined ? {} : { 'Content-Length': length },
  }
  return new Request('https://example.invalid/qa', init)
}
test('streaming limit counts bytes, checks declared lengths and cancels oversized bodies', async () => {
  const raw = JSON.stringify({ action: 'post', game, note: 'Testing 🎮' })
  const bytes = Buffer.from(raw)
  const boundary = bytes.indexOf('🎮') + 1
  const parts = [bytes.subarray(0, boundary), bytes.subarray(boundary)]
  for (const length of [String(bytes.byteLength), undefined]) {
    const req = request(parts, length)
    assert.equal(await readBody(req, bytes.byteLength), raw)
    assert.equal(req.body?.locked, false)
  }
  for (const length of ['0', 'invalid', String(bytes.byteLength + 1)]) {
    await assert.rejects(readBody(request(parts, length)), rejected(400))
  }
  await assert.rejects(readBody(request([])), rejected(400))
  await assert.rejects(readBody(request(parts, '3000001')), rejected(413))
  let cancelled = false
  const large = request(parts, undefined, () => {
    cancelled = true
  })
  await assert.rejects(readBody(large, bytes.byteLength - 1), rejected(413))
  assert.equal(cancelled, true)
  assert.equal(large.body?.locked, false)
})

test('password changes use a signed-in tester and never accept a target or a digest', () => {
  const change = { action: 'changePassword', currentPassword: 'synthetic only', password }
  invalid(
    { ...change, id: uid },
    { ...change, username: 'Fixture' },
    { ...change, digest: code },
    { ...change, currentPassword: '' },
    { ...change, currentPassword: 'a'.repeat(129) },
    { ...change, password: 'twelve      ' },
    { ...change, password: 'a'.repeat(129) },
    { ...change, password: 'long with a \0 character' },
    { action: 'tester-password', previous: code, replacement: code },
  )
})
