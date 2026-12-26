import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { IssueError, secret } from '../lib/input'
import { digest, matchesPassword, screenshot, storePassword, token } from '../lib/security'

test('opaque tokens and stored digests use the gateway’s lowercase hex format', () => {
  const first = token()
  const second = token()
  assert.notEqual(first, second)
  for (const value of [first, second, digest(first), digest(second)])
    assert.equal(secret.safeParse(value).success, true)
  assert.notEqual(first, digest(first))
  assert.equal(digest(first), digest(first))
  assert.notEqual(digest(first), digest(second))
})

test('Argon2id stores salted password hashes and validates the exact original input', async () => {
  const password = '  Example-only phrase 🎮  '
  const first = await storePassword(password)
  const second = await storePassword(password)
  assert.match(first, /^\$argon2id\$/)
  assert.notEqual(first, second)
  assert.equal(first.includes(password), false)
  assert.equal(await matchesPassword(first, password), true)
  assert.equal(await matchesPassword(second, password), true)
  assert.equal(await matchesPassword(first, password.trim()), false)
  assert.equal(await matchesPassword(first, 'another example phrase'), false)
})

test('missing users and malformed stored password values return false', async () => {
  for (const stored of [null, undefined, {}, 'plain text', '$argon2id$incomplete']) {
    assert.equal(await matchesPassword(stored, 'a test password'), false)
  }
})

const dataURI = (format: string, bytes: Buffer) =>
  'data:image/' + format + ';base64,' + bytes.toString('base64')
const picture = (width = 80, height = 40) =>
  sharp({ create: { width, height, channels: 3, background: '#982b22' } })
async function convert(format: string, bytes: Buffer) {
  const result = await screenshot(dataURI(format, bytes))
  const output = Buffer.from(result, 'base64')
  assert.equal(output.toString('base64'), result)
  assert.ok(output.length > 0 && output.length <= 400000)
  const metadata = await sharp(output).metadata()
  assert.equal(metadata.format, 'webp')
  assert.equal(metadata.exif, undefined)
  assert.equal(metadata.icc, undefined)
  assert.equal(metadata.orientation, undefined)
  return metadata
}
async function rejectImage(source: string) {
  await assert.rejects(screenshot(source), (e: unknown) => e instanceof IssueError && e.status === 400)
}
test('supported screenshot inputs are re-encoded as metadata-free WebP without enlargement', async () => {
  for (const format of ['png', 'jpeg', 'webp'] as const) {
    const bytes = await picture().toFormat(format).withMetadata().toBuffer()
    const source = await sharp(bytes).metadata()
    assert.ok(source.exif || source.icc)
    const output = await convert(format, bytes)
    assert.equal(output.width, 80)
    assert.equal(output.height, 40)
    if (format === 'webp')
      assert.notDeepEqual(bytes, Buffer.from(await screenshot(dataURI(format, bytes)), 'base64'))
  }
})

test('EXIF rotation is applied before stripping metadata, with aspect-preserving size limits', async () => {
  const rotated = await picture(2400, 1200).jpeg().withMetadata({ orientation: 6 }).toBuffer()
  const output = await convert('jpeg', rotated)
  assert.equal(output.width, 900)
  assert.equal(output.height, 1800)
  const wide = await convert('png', await picture(3000, 1000).png().toBuffer())
  assert.equal(wide.width, 1800)
  assert.equal(wide.height, 600)
})

test('remote URLs, vector formats, corrupt payloads and mismatched raster types are rejected', async () => {
  const png = await picture().png().toBuffer()
  const webp = await picture().webp().toBuffer()
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"></svg>')
  for (const source of [
    '',
    'https://example.invalid/image.jpg',
    'data:image/jpeg;base64,',
    'data:image/png;base64,invalid',
    dataURI('svg+xml', svg),
    dataURI('png', svg),
    dataURI('gif', await picture().gif().toBuffer()),
    dataURI('jpeg', png),
    dataURI('png', webp),
    dataURI('png', png.subarray(0, 12)),
    dataURI('webp', webp.subarray(0, 16)),
  ])
    await rejectImage(source)
})

test('rejects oversized bytes, excess pixels and animated WebP using only memory fixtures', async () => {
  const png = await picture().png().toBuffer()
  const beyond = Buffer.alloc(2097153)
  png.copy(beyond)
  await rejectImage(dataURI('png', beyond))
  const tooManyPixels = await picture(5000, 4001).png().toBuffer()
  assert.ok(tooManyPixels.length < 2097152)
  await rejectImage(dataURI('png', tooManyPixels))
  const raw = Buffer.concat([Buffer.alloc(8 * 8 * 3, 0), Buffer.alloc(8 * 8 * 3, 255)])
  const animation = await sharp(raw, { raw: { width: 8, height: 16, channels: 3, pageHeight: 8 } })
    .webp({ delay: [100, 100] })
    .toBuffer()
  assert.equal((await sharp(animation).metadata()).pages, 2)
  await rejectImage(dataURI('webp', animation))
})

test('a detailed image that exceeds the initial WebP budget is recompressed before storage', async () => {
  // Deterministic grayscale noise keeps the input PNG small but hard to compress.
  const size = 840
  const pixels = Buffer.alloc(size * size)
  let seed = 1
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const png = await sharp(pixels, { raw: { width: size, height: size, channels: 1 } })
    .toColourspace('b-w')
    .png()
    .toBuffer()
  const initial = await sharp(png).webp({ quality: 84 }).toBuffer()
  assert.ok(initial.length > 400000)
  const result = await convert('png', png)
  assert.equal(result.width, size)
  assert.equal(result.height, size)
})
