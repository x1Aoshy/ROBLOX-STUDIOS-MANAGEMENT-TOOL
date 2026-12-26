import { session, checkHost, privateHeaders, rpc, errorResponse } from '@/lib/server'
import { IssueError } from '@/lib/input'
import { rangeOf } from '@/lib/evidence'
export const runtime = 'nodejs'
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkHost(request)
    const { id } = await params
    if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)
      throw new IssueError('Unknown screenshot.', 404)
    const slot = new URL(request.url).searchParams.get('slot')
    if (slot !== null && !/^[1-4]$/.test(slot)) throw new IssueError('Unknown attachment.', 404)
    const access = { id: Number(id), session: await session() }
    const result = slot
      ? await rpc('attachment', { ...access, slot: Number(slot) })
      : await rpc('evidence', access)
    const mime = slot ? result.mime : 'image/webp'
    const data = slot ? result.data : result.image
    if (!data || !mime || !['video/mp4', 'video/webm', 'image/webp'].includes(mime))
      throw new IssueError('Unknown attachment.', 404)
    const bytes = new Uint8Array(Buffer.from(data, 'base64'))
    const headers = {
      ...privateHeaders,
      'Content-Type': mime,
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
      'Content-Disposition': 'inline; filename="evidence.' + mime.split('/')[1] + '"',
    }
    const requested = request.headers.get('range')
    if (!requested)
      return new Response(bytes, { headers: { ...headers, 'Content-Length': String(bytes.length) } })
    const range = rangeOf(requested, bytes.length)
    if (!range)
      return new Response(null, {
        status: 416,
        headers: { ...headers, 'Content-Range': 'bytes */' + bytes.length },
      })
    const { start, end } = range
    return new Response(bytes.subarray(start, end + 1), {
      status: 206,
      headers: {
        ...headers,
        'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.length,
        'Content-Length': String(end - start + 1),
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
