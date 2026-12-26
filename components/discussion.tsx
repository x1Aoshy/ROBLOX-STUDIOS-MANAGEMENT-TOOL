'use client'

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import Image from 'next/image'
import {
  ArrowDown,
  ChevronDown,
  LoaderCircle,
  MessagesSquare,
  SendHorizontal,
  Users,
} from 'lucide-react'
import { games, type ChatMessage, type Send, type Viewer, type Person } from '@/lib/model'
import { MentionBox, MentionText } from './social'

type Props = {
  members: Person[]
  message?: number
  viewer: Viewer
  game: string
  setGame: (id: string) => void
  send: Send
}
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
const limit = 1500

type Feed = { rows: ChatMessage[]; gaps: number[] }

// Keep loaded history when a new page arrives, including after a long absence.
function merge(feed: Feed | undefined, page: ChatMessage[], before?: number): Feed {
  const rows = feed?.rows ?? []
  const known = new Set(rows.map((m) => m.id))
  const added = page.filter((m) => !known.has(m.id))
  if (feed && !before && !added.length) return feed
  const gaps = (feed?.gaps ?? []).filter((id) => id !== before)
  if (page.length === 60 && added.length === page.length) gaps.push(page[0].id)
  return { rows: [...rows, ...added].sort((a, b) => a.id - b.id), gaps }
}

type RoomProps = Omit<Props, 'setGame'> & { draft: string; write: (value: string) => void }

function Room({ viewer, game, send, draft, write, members, message }: RoomProps) {
  const highlighted = message
  const [feed, setFeed] = useState<Feed>()
  const [posting, setPosting] = useState(false)
  const [older, setOlder] = useState<number>()
  const [readError, setReadError] = useState('')
  const [postError, setPostError] = useState('')
  const [unread, setUnread] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const latest = useRef<Feed | undefined>(undefined)
  const scroll = useRef<{ top: number; height: number } | 'bottom' | null>(null)

  function apply(page: ChatMessage[], before?: number, own = false) {
    const box = list.current
    if (!box) return
    const prior = latest.current
    const update = merge(prior, page, before)
    if (update === prior) return
    if (before) {
      scroll.current = { top: box.scrollTop, height: box.scrollHeight }
    } else if (own || !prior || box.scrollHeight - box.scrollTop - box.clientHeight < 72) {
      scroll.current = 'bottom'
      setUnread(false)
    } else setUnread(true)
    latest.current = update
    setFeed(update)
  }
  useLayoutEffect(() => {
    const box = list.current
    const target = scroll.current
    if (box && target)
      box.scrollTop =
        target === 'bottom' ? box.scrollHeight : target.top + box.scrollHeight - target.height
    scroll.current = null
  }, [feed])
  const visited = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    if (!message || !feed || visited.current === message) return
    const row = document.getElementById('chat-' + message)
    if (row) {
      row.scrollIntoView({ block: 'center' })
      visited.current = message
    }
  }, [feed, message])

  const read = useEffectEvent(() => send({ action: 'chat', game }))
  const update = useEffectEvent((page: ChatMessage[]) => apply(page))
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    let busy = false
    let received = 0
    async function sync() {
      if (!active || busy || document.hidden || Date.now() - received < 1200) return
      busy = true
      try {
        const result = await read()
        if (!active) return
        if (result.messages) {
          if (message && visited.current !== message && !result.messages.some((m) => m.id === message)) {
            const older = await send({ action: 'chat', game, before: message + 1 })
            if (!active) return
            if (older.messages?.some((m) => m.id === message)) update(older.messages)
            else visited.current = message
          }
          update(result.messages)
          setReadError('')
        } else setReadError(result.error || 'Could not load the discussion.')
      } catch {
        if (active) setReadError('Could not reach the studio.')
      } finally {
        busy = false
        received = Date.now()
      }
    }
    void sync()
    const timer = window.setInterval(sync, 15000)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('focus', sync)
    }
  }, [game, retry, message, send])

  async function history(before: number) {
    if (older) return
    setOlder(before)
    try {
      const result = await send({ action: 'chat', game, before })
      if (result.messages) apply(result.messages, before)
      else setReadError(result.error || 'Could not load older messages.')
    } catch {
      setReadError('Could not load older messages.')
    } finally {
      setOlder(undefined)
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    const note = draft.trim()
    if (!feed || !note || note.length > limit || posting) return
    setPosting(true)
    setPostError('')
    try {
      const result = await send({ action: 'post', game, note })
      if (!list.current) return
      if (result.messages) {
        write('')
        apply(result.messages, undefined, true)
      } else setPostError(result.error || 'Could not send. Your draft is still here.')
    } catch {
      setPostError('Could not confirm delivery. Check the discussion before retrying.')
    } finally {
      setPosting(false)
    }
  }
  return (
    <>
      {readError && (
        <div className="qd-error" role="alert">
          {readError}
          <button
            onClick={() => {
              setReadError('')
              setRetry((n) => n + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      <div className="qd-thread">
        <div
          className="qd-log"
          ref={list}
          tabIndex={0}
          role="log"
          aria-label="Team messages"
          aria-live="polite"
          onScroll={(e) => {
            const box = e.currentTarget
            if (box.scrollHeight - box.scrollTop - box.clientHeight < 48) setUnread(false)
          }}
        >
          {!feed ? (
            <p className="qd-blank" role="status">
              {readError ? 'Messages unavailable.' : 'Loading messages…'}
            </p>
          ) : !feed.rows.length ? (
            <div className="qd-blank">
              <MessagesSquare size={34} aria-hidden="true" />
              <h2>Start the discussion</h2>
              <p>Share a build update, ask for a second check or tell the team what you’re testing.</p>
            </div>
          ) : (
            feed.rows.map((message, i) => {
              const mine = message.actor.id === viewer.id
              const stamp = new Date(message.at)
              const date = day.format(stamp)
              const gap = feed.gaps.includes(message.id)
              return (
                <div
                  className="qd-line"
                  key={message.id}
                  id={'chat-' + message.id}
                  data-highlight={message.id === highlighted || undefined}
                >
                  {gap && (
                    <button
                      type="button"
                      className="qd-more"
                      disabled={!!older}
                      onClick={() => void history(message.id)}
                    >
                      {older === message.id ? 'Loading earlier messages…' : 'Load older messages'}
                    </button>
                  )}
                  {(gap || i === 0 || day.format(new Date(feed.rows[i - 1].at)) !== date) && (
                    <div className="qd-day">{date}</div>
                  )}
                  <article className={mine ? 'qd-mine' : undefined}>
                    <span className="qd-avatar" aria-hidden="true">
                      {message.actor.username.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <header>
                        <b>{mine ? 'You' : message.actor.username}</b>
                        <span>{message.actor.role}</span>
                        <time dateTime={message.at} title={stamp.toLocaleString('en-US')}>
                          {clock.format(stamp)}
                        </time>
                      </header>
                      <p dir="auto">
                        <MentionText text={message.note} />
                      </p>
                    </div>
                  </article>
                </div>
              )
            })
          )}
        </div>
        {unread && (
          <button
            type="button"
            className="qd-jump"
            onClick={() => {
              if (list.current) list.current.scrollTop = list.current.scrollHeight
              setUnread(false)
            }}
          >
            <ArrowDown size={15} />
            New messages
          </button>
        )}
      </div>
      <form className="qd-compose" onSubmit={submit}>
        {postError && (
          <p role="alert" className="qd-error">
            {postError}
          </p>
        )}
        <div>
          <MentionBox
            people={[...members, ...(feed?.rows.map((m) => m.actor) ?? [])]}
            self={viewer.id}
            value={draft}
            write={write}
            readOnly={posting}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                window.matchMedia('(pointer:fine)').matches
              ) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
            aria-label="Message the team"
            placeholder="Write a message or @mention…"
            maxLength={limit}
            rows={2}
          />
          <button
            type="submit"
            className="qd-send"
            disabled={posting || !draft.trim() || !feed}
            aria-label={posting ? 'Sending message' : 'Send message'}
          >
            {posting ? <LoaderCircle size={18} /> : <SendHorizontal size={18} />}
            <span>{posting ? 'Sending…' : 'Send'}</span>
          </button>
        </div>
        <footer>
          <span>
            <Users size={14} aria-hidden="true" />
            Visible to all staff and testers
          </span>
          <span>
            {draft.length} / {limit}
          </span>
        </footer>
      </form>
    </>
  )
}

export function Discussion({ viewer, game, setGame, send, members, message }: Props) {
  const selected = games.find((g) => g.id === game) ?? games[0]
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  return (
    <section className="qa-discussion" aria-labelledby="qd-title">
      <div className="qd-head">
        <h1 id="qd-title">Team discussion</h1>
        <label className="qd-select">
          <Image src={selected.cover} width={48} height={32} unoptimized alt="" />
          <select
            aria-label="Discussion game"
            value={selected.id}
            onChange={(e) => setGame(e.target.value)}
          >
            {games.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <ChevronDown size={17} aria-hidden="true" />
        </label>
      </div>
      <div className="qd-panel">
        <Room
          key={selected.id + ':' + (message ?? '')}
          members={members}
          message={message}
          game={selected.id}
          send={send}
          viewer={viewer}
          draft={drafts[selected.id] ?? ''}
          write={(value) => setDrafts((old) => ({ ...old, [selected.id]: value }))}
        />
      </div>
    </section>
  )
}
