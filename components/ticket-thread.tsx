import { useId, useRef, useState } from 'react'
import { timeline } from '../lib/ticket-view'
import Image from 'next/image'
import {
  ArrowDown,
  ArrowUpRight,
  ChevronDown,
  CheckCheck,
  History,
  MessageCircle,
  Reply,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { games, type Person, type TicketDetail, type EventRow } from '../lib/model'
import { Files } from './attachments'
import { MentionText } from './social'

export function PersonIcon({ person }: { person: Person }) {
  const initials = person.username
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
  const swatch = [...person.username].reduce((n, c) => n + c.charCodeAt(0), 0) % 6
  return (
    <span className="qt-person" data-tone={swatch} aria-hidden="true">
      {(initials || person.username.slice(0, 1)).toUpperCase()}
    </span>
  )
}

function Stamp({ value, compact = false }: { value: string; compact?: boolean }) {
  const date = new Date(value)
  const today = date.toDateString() === new Date().toDateString()
  return (
    <time
      dateTime={value}
      title={date.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'long' })}
    >
      {date.toLocaleString(
        'en-US',
        compact
          ? today
            ? { timeStyle: 'short' }
            : {
                month: 'short',
                day: 'numeric',
                ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' as const }),
                hour: 'numeric',
                minute: '2-digit',
              }
          : { dateStyle: 'medium', timeStyle: 'short' },
      )}
    </time>
  )
}
function Evidence({ event }: { event: EventRow }) {
  if (event.files?.length) return <Files id={event.id} files={event.files} />
  if (!event.image) return null
  return (
    <a
      href={'/api/evidence/' + event.id}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={'Open screenshot from ' + event.actor.username + ' in a new tab'}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- viewer cookies are required for each private attachment */}
      <img loading="lazy" alt="Ticket screenshot" src={'/api/evidence/' + event.id} />
      <span>
        Open screenshot <ArrowUpRight />
      </span>
    </a>
  )
}

type Respond = (username: string) => void

function ReplyButton({ person, reply }: { person: Person; reply: Respond }) {
  const label = 'Reply to @' + person.username
  return (
    <button
      type="button"
      className="qi-icon qi-reply"
      title={label}
      aria-label={label}
      onClick={() => reply(person.username)}
    >
      <Reply />
    </button>
  )
}

export function TicketReport({ ticket: t, reply }: { ticket: TicketDetail; reply?: Respond }) {
  const created = t.activity.find((e) => e.action === 'created')
  const fields = [
    ['Steps to reproduce', t.steps],
    ['Expected result', t.expected],
    ['Actual result', t.actual],
  ].filter(([, value]) => value)
  return (
    <article className="qi-report qi-events" aria-label="Original report">
      <header>
        <PersonIcon person={t.reporter} />
        <strong>{t.reporter.username}</strong>
        <span>{t.reporter.role}</span>
        <Stamp value={t.createdAt} compact />
        {reply && <ReplyButton person={t.reporter} reply={reply} />}
      </header>
      <p dir="auto">{t.description}</p>
      {created && <Evidence event={created} />}
      {!!fields.length && (
        <details>
          <summary>
            <span>{t.steps ? 'Steps to reproduce' : 'Test details'}</span>
            <ChevronDown />
          </summary>
          {fields.map(([label, value]) => (
            <section key={label}>
              {label !== 'Steps to reproduce' && <h3>{label}</h3>}
              <p dir="auto">{value}</p>
            </section>
          ))}
        </details>
      )}
    </article>
  )
}

export function TicketContext({ ticket: t }: { ticket: TicketDetail }) {
  const game = games.find((g) => g.id === t.game)
  return (
    <>
      <section className="qi-context">
        <h3>Experience</h3>
        <div className="qi-product">
          {game && <Image src={game.cover} alt="" width={54} height={36} unoptimized />}
          <strong>{game?.name ?? t.game}</strong>
        </div>
        <dl className="qt-facts">
          <div>
            <dt>Platform</dt>
            <dd>{t.platform}</dd>
          </div>
          <div>
            <dt>Build</dt>
            <dd>{t.build || 'Not specified'}</dd>
          </div>
        </dl>
      </section>
      <section className="qi-context">
        <h3>Reported by</h3>
        <div className="qi-product">
          <PersonIcon person={t.reporter} />
          <strong>
            {t.reporter.username} <small>{t.reporter.role}</small>
          </strong>
        </div>
        <dl className="qt-facts">
          <div>
            <dt>Created</dt>
            <dd>
              <Stamp value={t.createdAt} />
            </dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>
              <Stamp value={t.updatedAt} />
            </dd>
          </div>
        </dl>
      </section>
    </>
  )
}

export function Activity({
  ticket,
  viewer,
  jump,
  reply,
  search,
  setSearch,
}: {
  ticket: TicketDetail
  viewer: Person
  jump: () => void
  reply: Respond
  search: string
  setSearch: (query: string) => void
}) {
  const [commentsOnly, setComments] = useState(false)
  const [finding, find] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const fieldId = useId()
  const events = timeline(ticket.activity, commentsOnly, search)
  const filtered = !!search.trim()
  const downLabel = filtered ? 'Jump to last match' : 'Jump to latest activity'
  function toggleSearch() {
    if (finding) {
      setSearch('')
      find(false)
      trigger.current?.focus({ preventScroll: true })
    } else {
      find(true)
      requestAnimationFrame(() => field.current?.focus())
    }
  }
  return (
    <section className="qi-activity" aria-label="Ticket history">
      <div className="qi-history-bar">
        <div className="qi-history-tools">
          <div role="group" aria-label="Filter ticket history">
            <button type="button" aria-pressed={!commentsOnly} onClick={() => setComments(false)}>
              <History />
              All activity
            </button>
            <button type="button" aria-pressed={commentsOnly} onClick={() => setComments(true)}>
              <MessageCircle />
              Comments <span>{ticket.comments}</span>
            </button>
          </div>
          <div>
            {ticket.activity.some((event) => event.action !== 'created') && (
              <button
                type="button"
                className="qi-icon"
                aria-label={finding ? 'Close history search' : 'Search history'}
                title={finding ? 'Close history search' : 'Search history'}
                aria-expanded={finding}
                aria-controls={finding ? fieldId : undefined}
                ref={trigger}
                onClick={toggleSearch}
              >
                {finding ? <X /> : <Search />}
              </button>
            )}
            {events.length > 0 && (
              <button
                type="button"
                className="qi-icon"
                aria-label={downLabel}
                title={downLabel}
                onClick={jump}
              >
                <ArrowDown />
              </button>
            )}
          </div>
        </div>
        {finding && (
          <div className="qi-history-search">
            <input
              type="search"
              aria-label="Search ticket history"
              placeholder="Find text or @name…"
              id={fieldId}
              ref={field}
              maxLength={100}
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
                e.preventDefault()
                e.stopPropagation()
                toggleSearch()
              }}
            />
            <span role="status" aria-live="polite">
              {events.length + (events.length === 1 ? ' result' : ' results')}
            </span>
          </div>
        )}
      </div>
      {!events.length && (
        <p className="qi-history-empty">
          {filtered
            ? 'No matches. Try another word or clear the search.'
            : commentsOnly
              ? 'No comments yet.'
              : 'No activity since the report.'}
        </p>
      )}
      <ol className="qi-events">
        {events.map((event) => {
          const comment = event.action === 'comment'
          const mine = event.actor.id === viewer.id
          return (
            <li key={event.id} data-kind={event.action} data-self={mine || undefined}>
              {comment ? (
                <PersonIcon person={event.actor} />
              ) : (
                <span className="qi-milestone" aria-hidden="true">
                  {event.action === 'vote' ? <CheckCheck /> : <SlidersHorizontal />}
                </span>
              )}
              <div className="qi-message">
                <div className="qi-who">
                  <strong>{event.actor.username}</strong>
                  {comment ? (
                    <span>{event.actor.role}</span>
                  ) : event.action === 'vote' ? (
                    'voted'
                  ) : (
                    'updated the ticket'
                  )}
                  <Stamp value={event.at} compact />
                  {comment && !mine && <ReplyButton person={event.actor} reply={reply} />}
                </div>
                {event.note && (
                  <p dir="auto">{comment ? <MentionText text={event.note} /> : event.note}</p>
                )}
                <Evidence event={event} />
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
