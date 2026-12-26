import { createHash, randomBytes } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'
import sharp from 'sharp'
import { IssueError } from './input'

export const token = () => randomBytes(32).toString('hex')
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export function storePassword(password: string) {
  // The package exports Algorithm as an ambient const enum. 2 selects Argon2id.
  return hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 3, parallelism: 1 })
}
export async function matchesPassword(stored: unknown, password: string) {
  if (typeof stored !== 'string' || !stored.startsWith('$argon2id$')) {
    await storePassword(password)
    return false
  }
  return verify(stored, password).catch(() => false)
}
// Decode only supported raster formats, strip private metadata, cap stored bytes.
// Neither an arbitrary link nor an SVG can become a screenshot.
export async function screenshot(source: string) {
  try {
    const comma = source.indexOf(',')
    const type = source.slice(0, comma)
    if (!['data:image/png;base64', 'data:image/jpeg;base64', 'data:image/webp;base64'].includes(type))
      throw new Error()
    const bytes = Buffer.from(source.slice(comma + 1), 'base64')
    if (!bytes.length || bytes.length > 2097152) throw new Error()
    const png = bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8
    const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
    if (!png && !jpeg && !webp) throw new Error()
    const input = sharp(bytes, { failOn: 'error', limitInputPixels: 20000000 })
    const { format, pages } = await input.metadata()
    if ((pages && pages !== 1) || type !== 'data:image/' + format + ';base64') throw new Error()
    for (const [size, q] of [
      [1800, 84],
      [1320, 75],
      [960, 65],
    ]) {
      const output = await input
        .clone()
        .rotate()
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: q })
        .toBuffer()
      if (output.length <= 400000) return output.toString('base64')
    }
  } catch {}
  throw new IssueError('Choose one PNG, JPEG or WebP screenshot up to 2 MB.')
}
