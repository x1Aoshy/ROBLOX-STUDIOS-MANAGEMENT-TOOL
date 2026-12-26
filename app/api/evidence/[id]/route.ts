import { session, checkHost, privateHeaders, rpc, errorResponse } from '@/lib/server'
import { IssueError } from '@/lib/input'
export const runtime = 'nodejs'
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkHost(request)
    const { id } = await params
    if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)
      throw new IssueError('Unknown screenshot.', 404)
    const { image } = await rpc('evidence', { id: Number(id), session: await session() })
    if (!image) throw new IssueError('Unknown screenshot.', 404)
    return new Response(new Uint8Array(Buffer.from(image, 'base64')), {
      headers: {
        ...privateHeaders,
        'Content-Type': 'image/webp',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
