'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, LoaderCircle, Paperclip, X } from 'lucide-react'
import type { Attachment } from '@/lib/model'

const LIMIT = 3_000_000
const CLIP = 2_600_000
const supported = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm']
type Pending = { url: string; size: number; video: boolean; name: string }

export const evidence = (form: FormData) => {
  const files = form.getAll('evidence').map(String).filter(Boolean)
  return files.length ? files : undefined
}

function encoded(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read this file.'))
    reader.readAsDataURL(file)
  })
}

function canvasFor(width: number, height: number, longest: number) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, longest / Math.max(width, height))
  canvas.width = Math.max(2, 2 * Math.floor((width * scale) / 2))
  canvas.height = Math.max(2, 2 * Math.floor((height * scale) / 2))
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw Error('Could not resize this file on this device.')
  return { canvas, context }
}

async function photo(file: File, url: string) {
  const image = new Image()
  image.src = url
  await image.decode().catch(() => {
    throw Error('This screenshot could not be opened.')
  })
  if (!image.naturalWidth || image.naturalWidth * image.naturalHeight > 28_000_000)
    throw Error('Choose a screenshot with fewer than 28 megapixels.')
  if (file.size <= 360_000) return file
  // Keep larger phone screenshots below the request limit, even in a set.
  for (const size of [1800, 1300, 900]) {
    const { canvas, context } = canvasFor(image.naturalWidth, image.naturalHeight, size)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const smaller = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.82))
    if (smaller && smaller.size <= 380_000) return smaller
  }
  throw Error('This screenshot is too detailed. Crop the area you want to share.')
}

// Larger phone captures are downscaled in the browser. Only frames from the
// chosen local file enter this silent stream. No screen, camera or mic access.
async function videoFile(file: File, url: string, abort: AbortSignal, progress: (n: number) => void) {
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.preload = 'metadata'
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve()
      video.onerror = () =>
        reject(Error('This clip could not be opened. Choose H.264 MP4 or VP8/VP9 WebM.'))
      video.src = url
    })
    abort.throwIfAborted()
    if (video.duration > 30.1 && Number.isFinite(video.duration))
      throw Error('Trim your recording to 30 seconds or less.')
    const width = video.videoWidth,
      height = video.videoHeight
    if (!width || !height || width * height > 4096 * 2160)
      throw Error('Choose a clip with a resolution of 4K or lower.')
    if (file.size <= CLIP && Math.max(width, height) <= 1920 && width * height <= 1920 * 1080)
      return file
    const type =
      typeof MediaRecorder !== 'undefined' &&
      ['video/mp4;codecs=avc1.42001E', 'video/webm;codecs=vp8', 'video/webm;codecs=vp9'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      )
    const { canvas, context } = canvasFor(width, height, 960)
    if (!type || !canvas.captureStream || !Number.isFinite(video.duration))
      throw Error('For this browser, use a clip up to 2.6 MB and 1080p.')
    const frames = canvas.captureStream(24)
    try {
      const recorder = new MediaRecorder(frames, {
        mimeType: type,
        videoBitsPerSecond: Math.min(1_500_000, Math.floor(12_000_000 / Math.max(1, video.duration))),
      })
      const chunks: Blob[] = []
      let frame = 0
      const capture = () => {
        context.drawImage(video, 0, 0, canvas.width, canvas.height)
        progress(Math.min(99, Math.round((video.currentTime / Math.max(video.duration, 0.01)) * 100)))
        if (!video.ended && !abort.aborted) frame = requestAnimationFrame(capture)
      }
      return await new Promise<Blob>((resolve, reject) => {
        let failed = false
        const fail = () => {
          failed = true
          clearTimeout(timer)
          video.pause()
          cancelAnimationFrame(frame)
          if (recorder.state !== 'inactive') recorder.stop()
          reject(Error('Clip preparation stopped. Try a shorter recording or a smaller file.'))
        }
        const timer = window.setTimeout(fail, 42000)
        abort.addEventListener('abort', fail, { once: true })
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data)
        }
        recorder.onstop = () => {
          clearTimeout(timer)
          abort.removeEventListener('abort', fail)
          cancelAnimationFrame(frame)
          if (failed) return
          const result = new Blob(chunks, { type: type.split(';')[0] })
          if (!result.size || result.size > CLIP)
            reject(Error('Could not fit the clip. Trim the recording and try again.'))
          else resolve(result)
        }
        recorder.onerror = fail
        video.onerror = fail
        video.onended = () => {
          if (recorder.state === 'recording') recorder.stop()
        }
        video
          .play()
          .then(() => {
            if (failed) return
            capture()
            recorder.start()
          })
          .catch(fail)
      })
    } finally {
      frames.getTracks().forEach((track) => track.stop())
    }
  } finally {
    video.pause()
    video.onerror = null
    video.removeAttribute('src')
    video.load()
  }
}

async function prepare(file: File, abort: AbortSignal, progress: (n: number) => void): Promise<Pending> {
  const video = file.type.startsWith('video/')
  if (!supported.includes(file.type) || !file.size) throw Error('Choose PNG, JPG, WebP, MP4 or WebM.')
  if (file.size > (video ? 90_000_000 : 12_000_000))
    throw Error(video ? 'Choose a clip under 90 MB.' : 'Choose a screenshot under 12 MB.')
  const url = URL.createObjectURL(file)
  try {
    const ready = video ? await videoFile(file, url, abort, progress) : await photo(file, url)
    abort.throwIfAborted()
    return { url: await encoded(ready), size: ready.size, video, name: file.name }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function Attachments({ track }: { track: (key: 'file', dirty: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const current = useRef<AbortController | null>(null)
  const [pending, setPending] = useState<Pending[]>([])
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const total = pending.reduce((n, f) => n + f.size, 0)
  const limit =
    'Up to four images or one silent MP4/WebM and three images. Clips up to 30 seconds. 3 MB total after resizing.'
  useEffect(
    () => () => {
      current.current?.abort()
      current.current = null
    },
    [],
  )
  function remove(index: number) {
    const left = pending.filter((_, i) => i !== index)
    setPending(left)
    setError('')
    track('file', left.length > 0)
  }
  async function pick(files: File[]) {
    if (!files.length || current.current) return
    if (
      files.length + pending.length > 4 ||
      files.filter((f) => f.type.startsWith('video/')).length + pending.filter((p) => p.video).length > 1
    ) {
      setError(limit)
      return
    }
    const session = new AbortController()
    current.current = session
    setError('')
    track('file', true)
    const next = [...pending]
    try {
      for (const f of files) {
        setStatus('Checking file…')
        const item = await prepare(f, session.signal, (n) => setStatus('Preparing clip · ' + n + '%'))
        if (session.signal.aborted) return
        if (item.size + next.reduce((n, v) => n + v.size, 0) > LIMIT)
          throw Error('Files exceed 3 MB. Shorten the clip or send another comment.')
        next.push(item)
        setPending([...next])
      }
    } catch (e) {
      if (!session.signal.aborted) setError(e instanceof Error ? e.message : 'Unable to open the file.')
    } finally {
      if (current.current === session) {
        current.current = null
        setStatus('')
        track('file', next.length > 0)
      }
    }
  }
  return (
    <div className="qi-attachment qt-evidence">
      <input
        type="file"
        hidden
        multiple
        ref={input}
        accept={supported.join(',')}
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? [])
          e.currentTarget.value = ''
          void pick(files)
        }}
      />
      {pending.map((f, i) => (
        <input key={i} type="hidden" name="evidence" value={f.url} />
      ))}
      {(pending.length > 0 || error || status) && (
        <div className="qt-staging">
          {pending.map((f, i) => (
            <div key={i} title={f.name}>
              {f.video ? (
                <video
                  src={f.url}
                  muted
                  playsInline
                  controls
                  preload="metadata"
                  aria-label="Attached silent clip"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- local preview
                <img src={f.url} alt={'Screenshot ' + (i + 1)} />
              )}
              <button
                type="button"
                disabled={!!status}
                onClick={() => remove(i)}
                aria-label={'Remove ' + f.name}
              >
                <X />
              </button>
            </div>
          ))}
          {pending.length > 0 && <span>{(total / 1e6).toFixed(2)} / 3 MB</span>}
          {status && (
            <span role="status">
              {status}{' '}
              <button type="button" onClick={() => current.current?.abort()}>
                Cancel
              </button>
            </span>
          )}
          {error && (
            <p className="qi-error" role="alert">
              {error}{' '}
              <button type="button" onClick={() => setError('')}>
                Dismiss
              </button>
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        className="qi-attach"
        disabled={!!status || pending.length === 4}
        data-loading={!!status}
        title={limit}
        aria-label={'Add files. ' + limit}
        onClick={() => input.current?.click()}
      >
        {status ? <LoaderCircle /> : <Paperclip />}
        <span>Add evidence</span>
        <small>Images or silent video · 30s max</small>
      </button>
      <p className="qt-file-hint">{limit} Keep personal information out of recordings.</p>
    </div>
  )
}

export function Files({ id, files }: { id: number; files: Attachment[] }) {
  return (
    <div className="qt-media">
      {files.map((item) => {
        const href = '/api/evidence/' + id + '?slot=' + item.slot
        return item.mime === 'image/webp' ? (
          <a key={item.slot} href={href} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- session-protected image */}
            <img src={href} alt={'Screenshot ' + item.slot} loading="lazy" />
            <span>
              Open screenshot <ArrowUpRight />
            </span>
          </a>
        ) : (
          <div key={item.slot}>
            <video
              controls
              playsInline
              muted
              preload="none"
              src={href}
              aria-label="Silent issue recording"
            />
            <a href={href} target="_blank" rel="noopener noreferrer">
              <span>
                Open clip · {(item.bytes / 1e6).toFixed(2)} MB <ArrowUpRight />
              </span>
            </a>
          </div>
        )
      })}
    </div>
  )
}
