import { IssueError } from './input'
import type { Attachment } from './model'
import { screenshot } from './security'

export const batchLimit = 3_000_000
export const clipLimit = 2_600_000
type Upload = { mime: Attachment['mime']; data: string }

// Rebuild the container around the validated video track only. Do not forward
// the original recording, filename, microphone, subtitle tracks or tags.
async function clip(source: string): Promise<Upload> {
  const problem = new IssueError(
    'Choose an H.264 MP4 or VP8/VP9 WebM up to 30 seconds, 1080p and 2.6 MB.',
  )
  const isMp4 = source.startsWith('data:video/mp4;base64,')
  const encoded = source.slice(source.indexOf(',') + 1)
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.length < 24 || bytes.length > clipLimit || bytes.toString('base64') !== encoded)
    throw problem
  const {
    Input,
    BufferSource,
    MP4,
    WEBM,
    EncodedPacketSink,
    Output,
    BufferTarget,
    EncodedVideoPacketSource,
    Mp4OutputFormat,
    WebMOutputFormat,
  } = await import('mediabunny')
  const input = new Input({ source: new BufferSource(bytes), formats: [isMp4 ? MP4 : WEBM] })
  try {
    const tracks = await input.getVideoTracks()
    if (tracks.length !== 1) throw problem
    const track = tracks[0]
    const codec = await track.getCodec()
    if (!codec || (isMp4 ? codec !== 'avc' : codec !== 'vp8' && codec !== 'vp9')) throw problem
    const width = await track.getCodedWidth(),
      height = await track.getCodedHeight()
    const config = await track.getDecoderConfig()
    if (
      !config ||
      !(width >= 2 && height >= 2 && width * height <= 1920 * 1080 && Math.max(width, height) <= 1920)
    )
      throw problem
    const target = new BufferTarget()
    const output = new Output({ target, format: isMp4 ? new Mp4OutputFormat() : new WebMOutputFormat() })
    const writer = new EncodedVideoPacketSource(codec)
    output.addVideoTrack(writer, { rotation: await track.getRotation() })
    await output.start()
    try {
      let count = 0,
        end = 0,
        size = 0
      const sink = new EncodedPacketSink(track)
      for await (const packet of sink.packets(undefined, undefined, { verifyKeyPackets: true })) {
        size += packet.data.byteLength
        end = Math.max(end, packet.timestamp + packet.duration)
        if (
          (count === 0 && packet.type !== 'key') ||
          count >= 2000 ||
          !packet.data.length ||
          size > clipLimit ||
          !Number.isFinite(end) ||
          end > 30.1 ||
          packet.timestamp < 0 ||
          packet.duration < 0
        )
          throw problem
        await writer.add(packet, count === 0 ? { decoderConfig: config } : undefined)
        count++
      }
      if (!count || end <= 0) throw problem
      await output.finalize()
    } catch {
      await output.cancel().catch(() => {})
      throw problem
    }
    if (!target.buffer || !target.buffer.byteLength || target.buffer.byteLength > clipLimit)
      throw problem
    return {
      mime: isMp4 ? 'video/mp4' : 'video/webm',
      data: Buffer.from(target.buffer).toString('base64'),
    }
  } catch {
    throw problem
  } finally {
    input.dispose()
  }
}

export async function filesForStorage(files: string[]) {
  if (!files.length || files.length > 4 || files.filter((f) => f.startsWith('data:video/')).length > 1)
    throw new IssueError('Choose up to four files including one video.')
  let total = 0
  const saved: Upload[] = []
  for (const file of files) {
    const media: Upload = file.startsWith('data:video/')
      ? await clip(file)
      : { mime: 'image/webp', data: await screenshot(file) }
    total += Buffer.byteLength(media.data, 'base64')
    if (total > batchLimit)
      throw new IssueError('Files exceed 3 MB. Remove a file or shorten the clip.', 413)
    saved.push(media)
  }
  return saved
}

// The files are small. Support a single HTTP byte range for browser playback.
export function rangeOf(range: string, length: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1] ? Number(match[1]) : Math.max(0, length - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), length - 1) : length - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= length)
    return null
  return { start, end }
}
