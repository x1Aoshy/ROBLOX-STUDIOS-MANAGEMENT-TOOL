import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { parseAction, IssueError } from '../lib/input'
import { filesForStorage, rangeOf } from '../lib/evidence'
import { games } from '../lib/model'
import {
  safeDestination,
  messageInHash,
  gameInHash,
  workspacePage,
  playtestInHash,
  releaseInHash,
  selectedRelease,
  studioHref,
} from '../lib/destination'

const game = games[0].id
const uuid = '00000000-0000-4000-8000-000000000001'
const sample = { action: 'playtests', game }
const plan = {
  ...sample,
  op: 'schedule',
  release: uuid,
  name: 'Smoke test',
  goal: 'Finish a round on desktop',
  testers: [uuid],
  startsAt: '2030-05-04T12:30:00Z',
}
const vote = { ...sample, op: 'result', sessionId: uuid, verdict: 'pass', note: '' }
const parse = (item: unknown) => parseAction(JSON.stringify(item))
test('playtest and personal tool commands keep all credential and actor fields server-owned', () => {
  for (const action of [
    { ...sample, op: 'list' },
    plan,
    vote,
    { ...vote, verdict: 'fail', note: 'A player cannot move after respawning.' },
    { ...sample, op: 'close', sessionId: uuid },
    { ...sample, op: 'link', release: uuid, ticket: 15 },
    { ...sample, op: 'unlink', release: uuid, ticket: 15 },
    { action: 'notices' },
    { action: 'notices', id: 1 },
    { action: 'notices', all: true },
    { action: 'history', page: 0, game, tester: uuid },
    { action: 'history', page: 0 },
    { action: 'similar', title: 'Buttons overlap', game },
  ]) {
    assert.deepEqual(parse(action), action)
    for (const patch of [{ actor: uuid }, { role: 'Admin' }, { session: uuid }]) {
      assert.throws(() => parse({ ...action, ...patch }), IssueError)
    }
  }
  for (const item of [
    { ...plan, testers: [] },
    { ...plan, testers: [uuid, uuid] },
    { ...plan, startsAt: '2030-05-04T12:00' },
    { ...plan, game: '00000' },
    { ...vote, verdict: 'fail', note: '  ' },
    { ...vote, verdict: 'review' },
    { ...sample, op: 'link', release: uuid, ticket: 0 },
    { ...sample, op: 'delete', sessionId: uuid },
    { action: 'notices', all: true, id: 3 },
    { action: 'notices', all: false },
    { action: 'notices', user: uuid },
    { action: 'similar', title: 'Hi', game },
    { action: 'history', page: -1 },
    { action: 'history', page: 0, game: 'invalid' },
    { action: 'attachment', id: 10, slot: 1 },
    { action: 'comment', id: 10, note: 'File', files: [] },
  ])
    assert.throws(() => parse(item), IssueError)
})
test('playtest and discussion return locations require exact internal routes and known game IDs', () => {
  const target = '#playtests?game=' + game + '&playtest=' + uuid
  assert.equal(safeDestination(target), target)
  assert.equal(gameInHash(target), game)
  assert.equal(workspacePage(target), '#playtests')
  assert.equal(playtestInHash(target), uuid)
  assert.equal(safeDestination(target + '&redirect=//invalid.example'), '')
  assert.equal(safeDestination(target.slice(0, -1)), '')
  const chat = '#discussion?game=' + game + '&message=21'
  assert.equal(messageInHash(chat), 21)
  assert.equal(gameInHash(chat), game)
  assert.equal(workspacePage(chat), '#discussion')
  for (const hash of [chat, '#playtests', '#playtests?game=' + game])
    assert.equal(safeDestination(hash), hash)
  for (const hash of [
    chat + '&redirect=/admin',
    chat + '987654321',
    chat + '#invite=42',
    '#discussion?game=123&message=1',
    '#playtests?game=' + game + '&session=1',
  ]) {
    assert.equal(safeDestination(hash), '')
  }
})
test('release handoffs are exact, scoped and never resolve to a different playable version', () => {
  const route = '#playtests?game=' + game + '&release=' + uuid
  assert.equal(safeDestination(route), route)
  assert.equal(gameInHash(route), game)
  assert.equal(workspacePage(route), '#playtests')
  assert.equal(releaseInHash(route), uuid)
  assert.equal(playtestInHash(route), undefined)
  assert.equal(
    studioHref(game, uuid),
    'https://panel.gobigstudios.org/#releases?game=' + game + '&release=' + uuid,
  )
  for (const bad of [
    route + '&playtest=' + uuid,
    route + '&release=' + uuid,
    route + '&redirect=//invalid.example',
    route.slice(0, -1),
    route.replace(game, '100'),
    route.replace('4000-8000', '4000-1000'),
    route.replace('release=', 'release=%2F'),
    route.replace('playtests', 'archive'),
  ]) {
    assert.equal(safeDestination(bad), '')
    assert.equal(releaseInHash(bad), undefined)
  }
  const draft = { id: uuid, version: '1.1', title: 'Draft', tickets: [], publishedAt: null }
  const published = {
    ...draft,
    version: '1.0',
    id: uuid.slice(0, -1) + '2',
    publishedAt: '2026-12-25T00:00:00.000Z',
  }
  const data = { releases: [draft, published], sessions: [], testers: [] }
  assert.equal(selectedRelease(data), draft)
  assert.equal(selectedRelease(data, published.id), published)
  assert.equal(selectedRelease({ ...data, releases: [draft] }, published.id), undefined)
  assert.equal(selectedRelease(data, undefined, uuid), undefined)
})
test('private recordings support bounded HTTP ranges including suffix reads', () => {
  assert.deepEqual(rangeOf('bytes=1-3', 10), { start: 1, end: 3 })
  assert.deepEqual(rangeOf('bytes=5-', 10), { start: 5, end: 9 })
  assert.deepEqual(rangeOf('bytes=-4', 10), { start: 6, end: 9 })
  assert.deepEqual(rangeOf('bytes=4-200', 10), { start: 4, end: 9 })
  for (const bad of ['bytes=-', 'bytes=-0', 'bytes=50-', 'bytes=4-1', 'bytes=3-4,6-', 'items=1-2']) {
    assert.equal(rangeOf(bad, 10), null)
  }
})

// A lossy WebP contains a VP8 key frame. Build an isolated two-frame recording
// without camera access, private test media or a platform-specific encoder.
async function clip(seconds: number) {
  const { BufferTarget, EncodedPacket, EncodedVideoPacketSource, Output, WebMOutputFormat } =
    await import('mediabunny')
  const still = await sharp({ create: { width: 32, height: 24, channels: 3, background: '#ed3026' } })
    .webp({ lossless: false })
    .toBuffer()
  const start = still.indexOf('VP8 ')
  assert.ok(start > 0)
  const frame = still.subarray(start + 8, start + 8 + still.readUInt32LE(start + 4))
  const target = new BufferTarget()
  const output = new Output({ target, format: new WebMOutputFormat() })
  const source = new EncodedVideoPacketSource('vp8')
  output.addVideoTrack(source)
  output.setMetadataTags({ title: 'Private title' })
  await output.start()
  await source.add(new EncodedPacket(frame, 'key', 0, seconds / 2), {
    decoderConfig: { codec: 'vp8', codedWidth: 32, codedHeight: 24 },
  })
  await source.add(new EncodedPacket(frame, 'key', seconds / 2, seconds / 2))
  await output.finalize()
  return 'data:video/webm;base64,' + Buffer.from(target.buffer!).toString('base64')
}
test('a small video is remuxed without metadata and can be submitted with multiple screenshots', async () => {
  const { Input, BufferSource, WEBM } = await import('mediabunny')
  const png = await sharp({ create: { width: 22, height: 22, channels: 3, background: 'white' } })
    .png()
    .toBuffer()
  const photo = 'data:image/png;base64,' + png.toString('base64')
  const evidence = [photo, await clip(1), photo, photo]
  const request = { action: 'comment', id: 8, note: 'Phone repro', evidence }
  assert.deepEqual(parse(request), request)
  const result = await filesForStorage(evidence)
  assert.deepEqual(
    result.map((f) => f.mime),
    ['image/webp', 'video/webm', 'image/webp', 'image/webp'],
  )
  const bytes = Buffer.from(result[1].data, 'base64')
  assert.equal(bytes.includes('Private title'), false)
  const input = new Input({ source: new BufferSource(bytes), formats: [WEBM] })
  try {
    assert.equal((await input.getVideoTracks()).length, 1)
    assert.equal((await input.getAudioTracks()).length, 0)
    assert.equal(await input.computeDuration(), 1)
  } finally {
    input.dispose()
  }
  for (const bad of [
    [evidence[1], evidence[1]],
    Array(5).fill(photo),
    [],
    ['https://example.invalid/a.mp4'],
    ['data:image/svg+xml;base64,AA=='],
  ]) {
    assert.throws(() => parse({ ...request, evidence: bad }), IssueError)
  }
  for (const bad of [
    [await clip(40)],
    ['data:video/mp4;base64,' + png.toString('base64')],
    [evidence[1].replace('webm', 'mp4')],
    ['data:video/webm;base64,' + Buffer.alloc(2600001).toString('base64')],
    ['data:video/mp4;base64,' + Buffer.from('....ftypmp42 not a real recording').toString('base64')],
  ])
    await assert.rejects(filesForStorage(bad), IssueError)
})
