'use client'

import { useState, useRef, useEffect, useEffectEvent, useCallback, type FormEvent } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Check,
  Gamepad2,
  Link2,
  Link2Off,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
  CheckCheck,
  LockKeyhole,
  Clock3,
} from 'lucide-react'
import Image from 'next/image'
import { toast } from 'sonner'
import { selectedRelease, studioHref } from '@/lib/destination'
import {
  games,
  type PlaytestAction,
  type PlaytestData,
  type Ticket,
  type Viewer,
  type Send,
} from '@/lib/model'
import { TesterHistory } from './inbox'

type Props = {
  playtest?: string
  release?: string
  selectRelease: (game: string, version?: string, keepPlaytest?: boolean) => void
  send: Send
  viewer: Viewer
  game: string
  setGame: (id: string) => void
  confirmLeave: () => boolean
  markDirty: (value: boolean) => void
  markBusy: (value: boolean) => void
  open: (id: number) => boolean
}
type Release = PlaytestData['releases'][number]
type Session = PlaytestData['sessions'][number]
type Commit = (action: PlaytestAction) => Promise<boolean>
type Mode = 'schedule' | 'link' | null
const date = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})
const labels = {
  list: 'Updated',
  schedule: 'Playtest scheduled',
  link: 'Ticket linked',
  unlink: 'Ticket removed from release',
  result: 'Result saved',
  close: 'Session closed',
}
function localStart() {
  const time = new Date(Date.now() + 3600000)
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function LinkTicket({
  release,
  game,
  send,
  commit,
  cancel,
  busy,
}: {
  release: Release
  game: string
  send: Send
  commit: Commit
  cancel: () => void
  busy: boolean
}) {
  const [query, write] = useState('')
  const [result, show] = useState<{ query: string; items: Ticket[]; error?: string }>()
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(
      async () => {
        const data = await send({
          action: 'list',
          filters: { game, page: 0, q: query.trim() || undefined },
        })
        if (active) show({ query, items: data.list?.items ?? [], error: data.error })
      },
      query ? 260 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, game, send])
  const candidates = result?.items.filter((t) => !release.tickets.some((old) => old.id === t.id))
  return (
    <div className="pt-chooser">
      <div className="pt-search">
        <Search size={16} />
        <input
          aria-label="Find tickets to link"
          placeholder="Find a ticket or #GB-…"
          type="search"
          maxLength={100}
          value={query}
          onChange={(e) => write(e.target.value)}
        />
        <button onClick={cancel} type="button" disabled={busy}>
          Cancel
        </button>
      </div>
      <div aria-live="polite">
        {result?.query !== query ? (
          <p>Looking for tickets…</p>
        ) : result.error ? (
          <p role="alert">{result.error}</p>
        ) : !candidates?.length ? (
          <p>No matches available. Search by ticket title or ID.</p>
        ) : (
          candidates.slice(0, 6).map((t) => (
            <button
              className="pt-hit"
              key={t.id}
              type="button"
              disabled={busy}
              onClick={() => void commit({ op: 'link', release: release.id, ticket: t.id })}
            >
              <small>GB-{t.id}</small>
              <span>{t.title}</span>
              <Plus size={16} />
            </button>
          ))
        )}
      </div>
    </div>
  )
}

function Schedule({
  release,
  testers,
  busy,
  save,
  cancel,
  markDirty,
}: {
  release: Release
  testers: PlaytestData['testers']
  busy: boolean
  save: Commit
  cancel: () => void
  markDirty: Props['markDirty']
}) {
  const [chosen, set] = useState<string[]>([])
  const [start] = useState(localStart)
  const [problem, warn] = useState('')
  function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim(),
      goal = String(form.get('goal')).trim()
    const when = new Date(String(form.get('when')))
    if (name.length < 3 || goal.length < 5 || !Number.isFinite(when.getTime()) || !chosen.length) {
      warn('Add a name, a test goal, a valid start and at least one tester.')
      return
    }
    warn('')
    void save({
      op: 'schedule',
      name,
      goal,
      startsAt: when.toISOString(),
      release: release.id,
      testers: chosen,
    })
  }
  return (
    <form className="pt-schedule" onSubmit={schedule} onChange={() => markDirty(true)}>
      <fieldset disabled={busy}>
        <div>
          <label>
            Session name
            <input required name="name" minLength={3} maxLength={80} placeholder="Mobile lobby check" />
          </label>
          <label>
            Starts in your time zone
            <input required type="datetime-local" name="when" defaultValue={start} />
          </label>
        </div>
        <label>
          What should testers verify?
          <textarea
            required
            name="goal"
            minLength={5}
            maxLength={1000}
            rows={3}
            placeholder="Include test steps, expected behavior and a device if needed. Keep private details out."
          />
        </label>
        <fieldset>
          <legend>Assign testers · {chosen.length} / 32</legend>
          {testers.length ? (
            <div className="pt-choice">
              {testers.map((t) => (
                <label key={t.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(t.id)}
                    disabled={!chosen.includes(t.id) && chosen.length === 32}
                    onChange={(e) =>
                      set(e.target.checked ? [...chosen, t.id] : chosen.filter((id) => id !== t.id))
                    }
                  />
                  {t.username}
                </label>
              ))}
            </div>
          ) : (
            <p>Ask an admin to invite a tester. They need to activate their account first.</p>
          )}
        </fieldset>
        {problem && (
          <p className="pt-problem" role="alert">
            {problem}
          </p>
        )}
        <footer>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button type="submit" className="pt-primary" disabled={!chosen.length}>
            <CalendarDays size={15} />
            Schedule
          </button>
        </footer>
      </fieldset>
    </form>
  )
}

function Result({
  session,
  save,
  busy,
  markDirty,
}: {
  session: Session
  save: Commit
  busy: boolean
  markDirty: Props['markDirty']
}) {
  const previous = session.testers[0]
  const [editing, setEditing] = useState(false)
  const [verdict, choose] = useState<'pass' | 'fail' | undefined>(previous?.verdict ?? undefined)
  const [note, write] = useState(previous?.note ?? '')
  const [now, setNow] = useState(() => Date.now())
  const delay = Date.parse(session.startsAt) - now
  useEffect(() => {
    if (delay <= 0) return
    const id = window.setTimeout(() => setNow(Date.now()), Math.min(delay + 10, 3600000))
    return () => clearTimeout(id)
  }, [delay])
  if (delay > 0)
    return (
      <p className="pt-hint">
        <Clock3 size={14} />
        Results open when the session starts.
      </p>
    )
  if (previous?.verdict && !editing)
    return (
      <div className="pt-outcome">
        <b>Your result</b>
        <span data-answer={previous.verdict}>{previous.verdict === 'pass' ? 'Passed' : 'Failed'}</span>
        {previous.note && <p>{previous.note}</p>}
        <button
          type="button"
          className="pt-link"
          disabled={busy}
          onClick={() => {
            choose(previous.verdict ?? undefined)
            write(previous.note ?? '')
            setEditing(true)
          }}
        >
          Edit result
        </button>
      </div>
    )
  const valid = !!verdict && (verdict === 'pass' || note.trim().length >= 3)
  return (
    <form
      className="pt-answer"
      onSubmit={async (e) => {
        e.preventDefault()
        if (
          valid &&
          verdict &&
          (await save({ op: 'result', sessionId: session.id, verdict, note: note.trim() }))
        )
          setEditing(false)
      }}
      onChange={() => markDirty(true)}
    >
      <fieldset disabled={busy}>
        <legend>Did the test pass?</legend>
        <div>
          {(['pass', 'fail'] as const).map((key) => (
            <label key={key} data-answer={key}>
              <input
                type="radio"
                required
                name="verdict"
                value={key}
                checked={verdict === key}
                onChange={() => choose(key)}
              />
              {key === 'pass' ? (
                <>
                  <Check size={15} />
                  Pass
                </>
              ) : (
                <>
                  <X size={15} />
                  Fail
                </>
              )}
            </label>
          ))}
        </div>
        {verdict && (
          <>
            <label>
              {verdict === 'pass' ? 'Notes (optional)' : 'What failed?'}
              <textarea
                rows={2}
                required={verdict === 'fail'}
                maxLength={1000}
                value={note}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <footer>
              <button
                type="button"
                onClick={() => {
                  setEditing(false)
                  choose(previous?.verdict ?? undefined)
                  write(previous?.note ?? '')
                  markDirty(false)
                }}
              >
                Cancel
              </button>
              <button type="submit" disabled={!valid} className="pt-primary">
                {editing ? 'Save changes' : 'Submit result'}
              </button>
            </footer>
          </>
        )}
      </fieldset>
    </form>
  )
}

function SessionCard({
  session,
  focused,
  staff,
  locked,
  busy,
  save,
  markDirty,
}: {
  session: Session
  focused: boolean
  staff: boolean
  locked: boolean
  busy: boolean
  save: Commit
  markDirty: Props['markDirty']
}) {
  const open = !session.closedAt && !locked
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'center' })
  }, [focused])
  const answered = session.testers.filter((p) => p.verdict)
  return (
    <article className="pt-session" ref={ref} data-focused={focused || undefined}>
      <header>
        <div>
          <h4>{session.name}</h4>
          <time dateTime={session.startsAt}>{date.format(Date.parse(session.startsAt))}</time>
        </div>
        <small className="pt-tag" data-live={open || undefined}>
          {open ? 'Open' : 'Closed'}
        </small>
      </header>
      <p>{session.goal}</p>
      {staff && (
        <p className="pt-facts">
          <Users size={16} />
          {answered.length} of {session.testers.length} responded
          <span>{answered.filter((t) => t.verdict === 'pass').length} passed</span>
          <span>{answered.filter((t) => t.verdict === 'fail').length} failed</span>
        </p>
      )}
      {staff ? (
        <details>
          <summary>
            <ChevronRight size={14} />
            Testers and results
          </summary>
          {session.testers.map((t) => (
            <div className="pt-outcome" key={t.id}>
              <b>{t.username}</b>
              <span data-answer={t.verdict}>
                {t.verdict === 'pass' ? 'Passed' : t.verdict === 'fail' ? 'Failed' : 'No result'}
              </span>
              {t.note && <p>{t.note}</p>}
            </div>
          ))}
        </details>
      ) : open ? (
        <Result {...{ session, save, busy, markDirty }} />
      ) : session.testers[0]?.verdict ? (
        <div className="pt-outcome">
          <b>Your result</b>
          <span data-answer={session.testers[0].verdict}>
            {session.testers[0].verdict === 'pass' ? 'Passed' : 'Failed'}
          </span>
          {session.testers[0].note && <p>{session.testers[0].note}</p>}
        </div>
      ) : (
        <p className="pt-hint">No result submitted.</p>
      )}
      {staff && open && (
        <button
          className="pt-close"
          disabled={busy}
          onClick={() => {
            if (window.confirm('Close this session? Testers will no longer be able to submit results.'))
              void save({ op: 'close', sessionId: session.id })
          }}
        >
          Close session
        </button>
      )}
    </article>
  )
}

function PlaytestList({
  viewer,
  game,
  playtest,
  release: requested,
  selectRelease,
  open,
  send,
  markBusy,
  markDirty,
  confirmLeave,
}: Omit<Props, 'setGame'>) {
  const staff = viewer.role !== 'Tester'
  const [data, show] = useState<PlaytestData>()
  const [mode, toggle] = useState<Mode>(null)
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  const [loading, spin] = useState(false)
  const request = useRef(0)
  const writing = useRef(false)
  const [drafts, track] = useState<string[]>([])
  const touched = useRef(new Set<string>())
  const dirty = (key: string, value: boolean) => {
    if (value) touched.current.add(key)
    else touched.current.delete(key)
    markDirty(touched.current.size > 0)
    track([...touched.current])
  }
  const reset = () => {
    touched.current.clear()
    track([])
    markDirty(false)
  }
  const cleanup = useEffectEvent(() => {
    request.current++
    markDirty(false)
    markBusy(false)
  })
  const refresh = useCallback(async () => {
    if (writing.current || touched.current.size) return
    const version = ++request.current
    spin(true)
    const res = await send({ action: 'playtests', game, op: 'list' })
    if (request.current !== version) return
    spin(false)
    if (res.playtests && !touched.current.size) {
      show(res.playtests)
      warn('')
    } else if (!res.playtests) warn(res.error || 'Could not load playtests.')
  }, [send, game])
  useEffect(() => {
    const update = () => {
      if (!document.hidden) void refresh()
    }
    const timer = window.setTimeout(update, 0)
    const interval = window.setInterval(update, 60000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', update)
      cleanup()
    }
  }, [refresh])
  const available = data?.releases ?? []
  const release = data && selectedRelease(data, requested, playtest)
  // Keep the selected version pinned when the release order changes on refresh.
  const pin = useEffectEvent((id: string) => selectRelease(game, id, !!playtest))
  useEffect(() => {
    if (release && !requested) pin(release.id)
  }, [release, requested])
  const linked = (id: string) => data?.sessions.filter((s) => s.release === id) ?? []
  const sessions = release ? linked(release.id) : []
  const listRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const list = listRef.current
    const active = list?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!list || !active) return
    const fit = () => {
      const a = list.getBoundingClientRect()
      const b = active.getBoundingClientRect()
      if (b.top < a.top || b.bottom > a.bottom)
        list.scrollTop += b.top - (a.top + a.height / 2 - b.height / 2)
    }
    const resize = new ResizeObserver(fit)
    resize.observe(list)
    fit()
    return () => resize.disconnect()
  }, [release?.id])
  const panel = studioHref(game, release?.id ?? requested, true)
  const changeMode = (next: Mode, choice?: string) => {
    if (!confirmLeave()) return
    reset()
    warn('')
    toggle(next)
    if (choice) selectRelease(game, choice)
  }
  const commit: Commit = async (action) => {
    if (writing.current) return false
    const version = ++request.current
    writing.current = true
    markBusy(true)
    lock(true)
    spin(false)
    warn('')
    try {
      const res = await send({ action: 'playtests', game, ...action })
      if (version !== request.current) return false
      if (!res.playtests) {
        const msg = res.error || 'Could not save playtest changes.'
        warn(msg)
        toast.error(msg)
        return false
      }
      show(res.playtests)
      if (action.op === 'schedule') {
        toggle(null)
        reset()
      }
      if (action.op === 'result') {
        dirty(action.sessionId, false)
        window.dispatchEvent(new Event('qa:result'))
      }
      toast.success(labels[action.op])
      return true
    } finally {
      writing.current = false
      if (version === request.current) {
        markBusy(false)
        lock(false)
      }
    }
  }
  const readonly = !!release?.publishedAt
  const complete = release?.tickets.filter((t) => t.status === 'Done').length ?? 0
  return (
    <>
      <div className="pt-subhead">
        <h2>
          {staff ? 'Releases' : 'Your sessions'}{' '}
          {data && <span>{staff ? available.length : data.sessions.length}</span>}
        </h2>
        {staff && (
          <a href={panel} target="_blank" rel="noopener noreferrer">
            <span className="pt-wide-link">
              {viewer.role === 'Admin' ? 'Manage releases' : 'View in Studio'}
            </span>
            <span className="pt-short-link">Studio</span>
            <ArrowUpRight size={14} />
          </a>
        )}
        <button
          disabled={busy || loading || !!drafts.length}
          title={drafts.length ? 'Finish your changes first' : 'Refresh playtests'}
          aria-label="Refresh playtests"
          onClick={() => void refresh()}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {error && (
        <p className="pt-problem" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Loading playtests…</p>}
      {data &&
        (!release && (requested || playtest) ? (
          <div className="pt-empty" role="status">
            <LockKeyhole size={32} />
            <h3>{playtest ? 'Playtest unavailable' : 'Release unavailable'}</h3>
            <p>This link is no longer available for this game or your account.</p>
            <button className="pt-primary" onClick={() => selectRelease(game)}>
              {staff ? 'Browse releases' : 'View your sessions'}
            </button>
          </div>
        ) : !release ? (
          <div className="pt-empty">
            <Gamepad2 size={32} />
            <h3>{staff ? 'No releases for this game yet' : 'No assigned sessions here yet'}</h3>
            <p>
              {staff
                ? 'Create a version in Studio to link tickets and plan your first playtest.'
                : 'Choose another game, or check back when your team assigns a test.'}
            </p>
            {viewer.role === 'Admin' && (
              <a className="pt-primary" href={panel} target="_blank" rel="noopener noreferrer">
                Studio releases <ArrowUpRight size={15} />
              </a>
            )}
          </div>
        ) : (
          <div className="pt-layout" aria-busy={busy}>
            {available.length > 1 && (
              <div className="pt-version-picker">
                <select
                  aria-label="Choose release version"
                  value={release.id}
                  disabled={busy}
                  onChange={(event) => changeMode(null, event.target.value)}
                >
                  {available.map((r) => {
                    const count = linked(r.id).length
                    return (
                      <option key={r.id} value={r.id}>
                        {r.version} · {r.publishedAt ? 'Published' : staff ? 'Draft' : 'Assigned'} ·{' '}
                        {count} {count === 1 ? 'session' : 'sessions'}
                      </option>
                    )
                  })}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            )}
            <nav aria-label="Release versions" ref={listRef}>
              {available.map((r) => (
                <button
                  key={r.id}
                  aria-pressed={r.id === release.id}
                  disabled={busy}
                  onClick={() => changeMode(null, r.id)}
                >
                  <strong>{r.version}</strong>
                  <small>
                    {r.publishedAt ? 'Published' : staff ? 'Draft' : 'Assigned'} · {linked(r.id).length}{' '}
                    {linked(r.id).length === 1 ? 'session' : 'sessions'}
                  </small>
                </button>
              ))}
            </nav>
            <div className="pt-body" key={release.id}>
              <header>
                <div>
                  <span className="pt-version">
                    {readonly ? <LockKeyhole size={13} /> : <Gamepad2 size={15} />}{' '}
                    {readonly ? 'Published' : 'Version'} {release.version}
                  </span>
                  <h2>{staff && release.title ? release.title : 'Playtests for ' + release.version}</h2>
                </div>
                {staff && !readonly && mode !== 'schedule' && (
                  <button
                    type="button"
                    className="pt-primary"
                    disabled={busy}
                    onClick={() => changeMode('schedule')}
                  >
                    <Plus size={16} />
                    New session
                  </button>
                )}
              </header>
              {mode === 'schedule' && staff && !readonly && (
                <Schedule
                  key={release.id}
                  {...{ release, busy }}
                  testers={data.testers}
                  save={commit}
                  markDirty={(v) => dirty('schedule', v)}
                  cancel={() => changeMode(null)}
                />
              )}
              <div className="pt-grid">
                <section>
                  <h3>
                    <CalendarDays size={16} />
                    Sessions <small>{sessions.length}</small>
                  </h3>
                  {!sessions.length && (
                    <p className="pt-hint">No sessions scheduled for this version.</p>
                  )}
                  {sessions.map((session) => (
                    <SessionCard
                      key={session.id}
                      focused={playtest === session.id}
                      {...{ session, staff, busy }}
                      locked={readonly}
                      save={commit}
                      markDirty={(v) => dirty(session.id, v)}
                    />
                  ))}
                </section>
                <section>
                  <h3>
                    <CheckCheck size={16} />
                    Tickets{' '}
                    <small>
                      {complete} / {release.tickets.length} done
                    </small>
                  </h3>
                  {staff &&
                    !readonly &&
                    (mode === 'link' ? (
                      <LinkTicket
                        {...{ send, game, busy, release, commit }}
                        cancel={() => changeMode(null)}
                      />
                    ) : (
                      <button className="pt-link" disabled={busy} onClick={() => changeMode('link')}>
                        <Link2 size={15} />
                        Link tickets
                      </button>
                    ))}
                  {!release.tickets.length && <p className="pt-hint">No tickets linked yet.</p>}
                  {release.tickets.map((ticket) => (
                    <div key={ticket.id} className="pt-ticket">
                      <button disabled={busy} onClick={() => open(ticket.id)}>
                        <small>
                          GB-{ticket.id} <b data-priority={ticket.priority}>{ticket.priority}</b>
                        </small>
                        <strong>{ticket.title}</strong>
                        <span>{ticket.status}</span>
                      </button>
                      {staff && !readonly && (
                        <button
                          aria-label={'Unlink GB-' + ticket.id}
                          title="Unlink ticket"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                'Remove GB-' +
                                  ticket.id +
                                  ' from this release? The ticket stays in Issues.',
                              )
                            )
                              void commit({ op: 'unlink', release: release.id, ticket: ticket.id })
                          }}
                        >
                          <Link2Off size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </section>
              </div>
            </div>
          </div>
        ))}
    </>
  )
}
export function Playtests(props: Props) {
  const { game, setGame, send, viewer, confirmLeave } = props
  const current = games.find((g) => g.id === game) ?? games[0]
  return (
    <section className="pt-page" aria-labelledby="pt-title">
      <div className="pt-head">
        <h1 id="pt-title">Playtests</h1>
        <TesterHistory send={send} game={current.id} personal={viewer.role === 'Tester'} />
        <label>
          <Image src={current.cover} width={46} height={30} alt="" unoptimized />
          <select
            value={current.id}
            aria-label="Playtest game"
            onChange={(e) => {
              if (confirmLeave()) setGame(e.target.value)
            }}
          >
            {games.map((g) => (
              <option value={g.id} key={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <PlaytestList key={current.id + ':' + (props.playtest ?? '')} {...props} game={current.id} />
    </section>
  )
}
