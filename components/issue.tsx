'use client'

import { toast } from 'sonner'
import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Bug,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardList,
  ImagePlus,
  Lightbulb,
  Link2,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  SendHorizontal,
  SlidersHorizontal,
  UserRound,
  UserPlus,
  X,
} from 'lucide-react'
import {
  games,
  kinds,
  platforms,
  priorities,
  statuses,
  type IssueAction,
  type Kind,
  type Person,
  type Platform,
  type Priority,
  type Send,
  type Stage,
  type TicketDetail,
  type Viewer,
} from '../lib/model'

type Props = {
  id: number | 'new'
  send: Send
  viewer: Viewer
  members: Person[]
  game: string
  close: () => void
  changed: (id: number) => void
  markDirty?: (dirty: boolean) => void
  markBusy?: (busy: boolean) => void
}
type Submit = (form: HTMLFormElement, action: IssueAction) => Promise<boolean>
type Track = (key: 'create' | 'manage' | 'vote' | 'comment' | 'file', dirty: boolean) => void
type DetailProps = Pick<Props, 'members' | 'viewer'> & {
  ticket: TicketDetail
  submit: Submit
  track: Track
}
const icons = { Bug, Feedback: Lightbulb, Task: ClipboardList }
const actions = {
  created: 'opened this ticket',
  vote: 'voted',
  change: 'updated the ticket',
  comment: 'commented',
}

function text(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim()
}

function Screenshot({ track }: { track?: Track }) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  function clear() {
    if (input.current) input.current.value = ''
    track?.('file', false)
    setPreview('')
    setError('')
  }
  async function select(file: File) {
    track?.('file', true)
    setLoading(true)
    setError('')
    setPreview('')
    try {
      if (
        !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
        !file.size ||
        file.size > 2 * 1024 * 1024
      )
        throw Error('Choose a PNG, JPEG or WebP screenshot up to 2 MB.')
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(Error('Could not read the file. Choose another screenshot.'))
        reader.readAsDataURL(file)
      })
      const img = new Image()
      img.src = url
      await img.decode().catch(() => {
        throw Error('Could not open this image. Choose another screenshot.')
      })
      setPreview(url)
    } catch (err) {
      clear()
      setError(err instanceof Error ? err.message : 'Could not open this image.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="qi-attachment">
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          if (file) void select(file)
        }}
      />
      <input type="hidden" name="evidence" value={preview} />
      {preview ? (
        <div className="qi-preview">
          {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
          <img src={preview} alt="Attached screenshot" />
          <button type="button" className="qi-icon" onClick={clear} aria-label="Remove screenshot">
            <X />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="qi-attach"
          aria-label={loading ? 'Checking screenshot' : 'Add screenshot. PNG, JPEG or WebP up to 2 MB'}
          title="Add screenshot · PNG, JPEG or WebP up to 2 MB"
          disabled={loading}
          data-loading={loading}
          onClick={() => input.current?.click()}
        >
          <ImagePlus />
          <span>{loading ? 'Checking image…' : 'Add screenshot'}</span>{' '}
          <small>PNG, JPEG or WebP · 2 MB max</small>
        </button>
      )}
      {error && (
        <div className="qi-error" role="alert">
          {error}{' '}
          <button type="button" onClick={clear}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  )
}

function Create({
  game,
  viewer,
  submit,
  track,
}: Pick<Props, 'game' | 'viewer'> & { submit: Submit; track: Track }) {
  const [kind, setKind] = useState<Kind>('Bug')
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    void submit(e.currentTarget, {
      action: 'create',
      report: {
        game: text(data, 'game'),
        kind,
        title: text(data, 'title'),
        description: text(data, 'description'),
        platform: text(data, 'platform') as Platform,
        priority: text(data, 'priority') as Priority,
        build: text(data, 'build'),
        steps: kind === 'Bug' ? text(data, 'steps') : '',
        expected: kind === 'Bug' ? text(data, 'expected') : '',
        actual: kind === 'Bug' ? text(data, 'actual') : '',
        evidence: text(data, 'evidence') || undefined,
      },
    })
  }
  return (
    <form className="qi-create" onSubmit={create} onChange={() => track('create', true)}>
      <div className="qi-scroll qi-stack">
        <fieldset className="qi-choices">
          <legend>Ticket type</legend>
          {kinds
            .filter((k) => viewer.role !== 'Tester' || k !== 'Task')
            .map((k) => {
              const Icon = icons[k]
              return (
                <label key={k}>
                  <input
                    type="radio"
                    name="kind"
                    value={k}
                    checked={kind === k}
                    onChange={() => setKind(k)}
                  />
                  <Icon />
                  {k}
                </label>
              )
            })}
        </fieldset>
        <label>
          Experience
          <select name="game" required defaultValue={games.some((g) => g.id === game) ? game : ''}>
            <option disabled value="">
              Choose an experience
            </option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Title
          <input
            name="title"
            required
            minLength={3}
            maxLength={140}
            placeholder={
              kind === 'Bug'
                ? 'What went wrong?'
                : kind === 'Task'
                  ? 'What needs to be done?'
                  : 'Summarize your suggestion'
            }
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            required
            minLength={5}
            maxLength={4000}
            rows={4}
            placeholder={
              kind === 'Bug'
                ? 'Where did it happen, and how did it affect play?'
                : kind === 'Task'
                  ? 'Describe the work and how to verify it.'
                  : 'What would you change, and why?'
            }
          />
        </label>
        <div className="qi-fields">
          <label>
            Platform
            <select name="platform" defaultValue="All">
              {platforms.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue="Medium">
              {priorities.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Build <small>Optional</small>
            <input name="build" maxLength={60} placeholder="e.g. 1.4.2" />
          </label>
        </div>
        <details hidden={kind !== 'Bug'} className="qi-details">
          <summary>
            <ChevronDown />
            Steps to reproduce <small>Optional</small>
          </summary>
          <div className="qi-stack">
            <label>
              Steps
              <textarea
                rows={3}
                name="steps"
                maxLength={2000}
                placeholder={'1. Join the game\n2. Open the inventory'}
              />
            </label>
            <label>
              Expected result
              <textarea rows={2} name="expected" maxLength={2000} />
            </label>
            <label>
              Actual result
              <textarea rows={2} name="actual" maxLength={2000} />
            </label>
          </div>
        </details>
        <Screenshot />
      </div>
      <footer className="qi-footer">
        <Dialog.Close asChild>
          <button type="button">Cancel</button>
        </Dialog.Close>
        <button className="qi-primary">
          Create ticket <ArrowUpRight />
        </button>
      </footer>
    </form>
  )
}

type Settings = { status: Stage; priority: Priority; dueDate: string; assignee: string }
function Manage({ viewer, members, ticket, submit, track }: DetailProps) {
  const admin = viewer.role === 'Admin'
  const current: Settings = {
    status: ticket.status,
    priority: ticket.priority,
    dueDate: ticket.dueDate ?? '',
    assignee: ticket.assignee?.id ?? '',
  }
  const [draft, setDraft] = useState<{ base: Settings; values: Settings }>()
  const [note, setNote] = useState('')
  const [unchanged, setUnchanged] = useState(false)
  const values = draft?.values ?? current
  const conflicts =
    draft && (Object.keys(current) as (keyof Settings)[]).some((k) => current[k] !== draft.base[k])
  function update(fields: Partial<Settings>) {
    const next = { ...values, ...fields }
    const base = draft?.base ?? current
    const changed = (Object.keys(base) as (keyof Settings)[]).some((k) => next[k] !== base[k])
    setDraft(changed ? { base, values: next } : undefined)
    track('manage', changed || !!note)
    setUnchanged(false)
  }
  function reset(preserveNote = false) {
    setDraft(undefined)
    if (!preserveNote) setNote('')
    setUnchanged(false)
    track('manage', preserveNote && !!note)
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (conflicts) return
    if (!draft) {
      setUnchanged(true)
      return
    }
    const changes: Extract<IssueAction, { action: 'change' }> = {
      action: 'change',
      id: ticket.id,
      version: ticket.version,
    }
    if (values.status !== current.status) changes.status = values.status
    if (values.priority !== current.priority) changes.priority = values.priority
    if (values.dueDate !== current.dueDate) changes.dueDate = values.dueDate || null
    if (values.assignee !== current.assignee) changes.assignee = values.assignee || null
    if (note.trim()) changes.note = note.trim()
    const panel = e.currentTarget.closest('details')
    void submit(e.currentTarget, changes).then((ok) => {
      if (ok) {
        reset()
        if (panel) panel.open = false
      }
    })
  }
  return (
    <details className="qi-details qi-manage">
      <summary>
        <SlidersHorizontal />
        Manage ticket
        {(draft || note) && <small>Unsaved</small>}
        <ChevronDown />
      </summary>
      <form className="qi-stack" onSubmit={save}>
        {conflicts && (
          <div className="qi-error" role="alert">
            Settings changed while you were editing. Load the latest values and reapply your edits. Your
            note will stay here.
            <button type="button" onClick={() => reset(true)}>
              Load latest
            </button>
          </div>
        )}
        <div className="qi-fields qi-two">
          <label>
            Status
            <select value={values.status} onChange={(e) => update({ status: e.target.value as Stage })}>
              {statuses
                .filter(
                  (s) => admin || s !== 'Done' || ticket.status === 'Done' || values.status === 'Done',
                )
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </label>
          <label>
            Priority
            <select
              value={values.priority}
              onChange={(e) => update({ priority: e.target.value as Priority })}
            >
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Due date
            <input
              type="date"
              value={values.dueDate}
              onChange={(e) => update({ dueDate: e.target.value })}
            />
          </label>
          {admin ? (
            <label>
              Assignee
              <select value={values.assignee} onChange={(e) => update({ assignee: e.target.value })}>
                <option value="">Unassigned</option>
                {ticket.assignee && !members.some((m) => m.id === ticket.assignee?.id) && (
                  <option value={ticket.assignee.id}>{ticket.assignee.username}</option>
                )}
                {members
                  .filter((m) => m.role !== 'Tester')
                  .map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.username}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            !ticket.assignee && (
              <label className="qi-claim">
                <input
                  type="checkbox"
                  checked={values.assignee === viewer.id}
                  onChange={(e) => update({ assignee: e.target.checked ? viewer.id : '' })}
                />
                <UserPlus />
                Assign to me
              </label>
            )
          )}
        </div>
        <label>
          Change note <small>Optional</small>
          <textarea
            name="note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => {
              setNote(e.target.value)
              track('manage', !!draft || !!e.target.value)
            }}
          />
        </label>
        {unchanged && <p role="alert">Change a ticket field first, or post your note as a comment.</p>}
        <div className="qi-actions">
          {(draft || note) && (
            <button type="button" onClick={() => reset()}>
              Reset
            </button>
          )}
          <button className="qi-primary" disabled={!!conflicts}>
            Save changes
          </button>
        </div>
      </form>
    </details>
  )
}

function Vote({ ticket, submit, track }: Pick<DetailProps, 'ticket' | 'submit' | 'track'>) {
  const [draft, setDraft] = useState<{ round: number; verdict: 'pass' | 'fail'; note: string }>()
  const eligible = ticket.status === 'Ready for QA'
  function clear() {
    setDraft(undefined)
    track('vote', false)
  }
  if (draft && (!eligible || ticket.vote || draft.round !== ticket.round))
    return (
      <section className="qi-vote qi-stack">
        <h3>Round {draft.round} is no longer available to vote on</h3>
        {draft.note && <p>{draft.note}</p>}
        <button type="button" onClick={clear}>
          Discard unsent vote
        </button>
      </section>
    )
  if (!eligible) return null
  return (
    <section className="qi-vote qi-stack">
      <div className="qi-score">
        <h3>QA round {ticket.round}</h3>
        <span>{ticket.yes}/3 passed</span>
        <span>{ticket.no}/3 failed</span>
      </div>
      {ticket.vote ? (
        <p role="status">You voted {ticket.vote} this round.</p>
      ) : (
        <form
          className="qi-stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (draft)
              void submit(e.currentTarget, {
                action: 'vote',
                id: ticket.id,
                round: draft.round,
                verdict: draft.verdict,
                note: draft.note.trim(),
              }).then((ok) => {
                if (ok) clear()
              })
          }}
        >
          <p>Three passes close the ticket. Three failures reopen it. Vote once per round.</p>
          <fieldset className="qi-choices" aria-label="Test result">
            {(['pass', 'fail'] as const).map((verdict) => {
              const Icon = verdict === 'pass' ? Check : X
              return (
                <label key={verdict}>
                  <input
                    type="radio"
                    name="verdict"
                    value={verdict}
                    checked={draft?.verdict === verdict}
                    onChange={() => {
                      setDraft({ round: ticket.round, verdict, note: draft?.note ?? '' })
                      track('vote', true)
                    }}
                  />
                  <Icon />
                  {verdict === 'pass' ? 'Pass' : 'Fail'}
                </label>
              )
            })}
          </fieldset>
          {draft && (
            <>
              <label>
                {draft.verdict === 'fail' ? (
                  'What failed?'
                ) : (
                  <>
                    Test notes <small>Optional</small>
                  </>
                )}
                <textarea
                  required={draft.verdict === 'fail'}
                  name="note"
                  rows={2}
                  maxLength={500}
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                />
              </label>
              <div className="qi-actions">
                <button type="button" onClick={clear}>
                  Cancel
                </button>
                <button className="qi-primary">Submit {draft.verdict} vote</button>
              </div>
            </>
          )}
        </form>
      )}
    </section>
  )
}

function Stamp({ value }: { value: string }) {
  const date = new Date(value)
  return (
    <time
      dateTime={value}
      title={date.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'long' })}
    >
      {date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  )
}

function Activity({ ticket, viewer }: Pick<DetailProps, 'ticket' | 'viewer'>) {
  const events = [...ticket.activity].sort((a, b) => a.id - b.id)
  return (
    <section className="qi-activity">
      <h3>
        <MessageCircle />
        Activity{' '}
        <small>
          {ticket.comments} {ticket.comments === 1 ? 'comment' : 'comments'}
        </small>
      </h3>
      {!events.length && <p>No activity yet.</p>}
      <ol className="qi-events">
        {events.map((event) => (
          <li key={event.id} data-kind={event.action}>
            <div className="qi-avatar" data-self={event.actor.id === viewer.id} aria-hidden>
              {event.actor.username.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="qi-who">
                <strong>{event.actor.username}</strong>
                <span>{event.actor.role}</span>
                {event.action !== 'comment' && actions[event.action]}
                <Stamp value={event.at} />
              </div>
              {event.note && <p>{event.note}</p>}
              {event.image && (
                <a
                  href={'/api/evidence/' + event.id}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={'Open screenshot from ' + event.actor.username + ' in a new tab'}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- private route requires the viewer's session */}
                  <img loading="lazy" alt="Ticket screenshot" src={'/api/evidence/' + event.id} />
                  <span>
                    Open screenshot <ArrowUpRight />
                  </span>
                </a>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Composer({
  ticket,
  submit,
  track,
  jump,
}: Pick<DetailProps, 'ticket' | 'submit' | 'track'> & { jump: () => void }) {
  const [reset, setReset] = useState(0)
  const [note, setNote] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  async function comment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const ok = await submit(e.currentTarget, {
      action: 'comment',
      id: ticket.id,
      note: note.trim(),
      evidence: text(data, 'evidence') || undefined,
    })
    if (!ok) return
    setReset((n) => n + 1)
    setNote('')
    track('comment', false)
    track('file', false)
    requestAnimationFrame(() => {
      jump()
      input.current?.focus({ preventScroll: true })
    })
  }
  return (
    <form className="qi-composer" onSubmit={comment}>
      <Screenshot key={reset} track={track} />
      <textarea
        ref={input}
        name="note"
        aria-label="Add a comment"
        rows={1}
        required
        maxLength={2000}
        placeholder="Add a comment…"
        value={note}
        onChange={(e) => {
          setNote(e.target.value)
          track('comment', !!e.target.value)
        }}
      />
      <button
        className="qi-primary"
        aria-label="Post comment"
        aria-keyshortcuts="Control+Enter Meta+Enter"
        title="Post comment (Ctrl or ⌘ + Enter)"
      >
        <SendHorizontal />
        <span>Send</span>
      </button>
    </form>
  )
}

function Detail(props: DetailProps) {
  const { ticket: t, viewer } = props
  const thread = useRef<HTMLDivElement>(null)
  const follow = useRef(false)
  const latest = t.activity.at(-1)?.id
  function jump() {
    const el = thread.current
    if (el) el.scrollTop = el.scrollHeight
  }
  useEffect(() => {
    if (follow.current) jump()
  }, [latest])
  return (
    <>
      <div
        className="qi-scroll qi-view"
        ref={thread}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30
        }}
      >
        <div className="qi-summary">
          <div className="qi-tags">
            <span className="qi-game">{games.find((game) => game.id === t.game)?.name ?? t.game}</span>
            <span className="qi-compact-kind">{t.kind}</span>
            <span data-stage={t.status}>{t.status}</span>
            <span data-priority={t.priority}>{t.priority} priority</span>
            <span>{t.platform}</span>
            {t.build && <span>Build {t.build}</span>}
          </div>
          <h2>{t.title}</h2>
          <div className="qi-byline">
            <span>
              <UserRound />
              <span>
                Reported by <strong>{t.reporter.username}</strong>
              </span>
            </span>
            <span>
              <Clock3 />
              <Stamp value={t.createdAt} />
            </span>
            <button
              type="button"
              onClick={jump}
              title="Jump to latest activity"
              aria-label="Jump to latest activity"
            >
              <MessageCircle />
              {t.comments}
              <ArrowDown />
            </button>
          </div>
          <dl className="qi-meta">
            <div>
              <dt>
                <UserPlus />
                Assignee
              </dt>
              <dd>{t.assignee?.username ?? 'Unassigned'}</dd>
            </div>
            <div>
              <dt>
                <CalendarDays />
                Due
              </dt>
              <dd>
                {t.dueDate ? (
                  <time dateTime={t.dueDate}>
                    {new Date(t.dueDate).toLocaleDateString('en-US', {
                      dateStyle: 'medium',
                      timeZone: 'UTC',
                    })}
                  </time>
                ) : (
                  'None'
                )}
              </dd>
            </div>
          </dl>
          {viewer.role !== 'Tester' && <Manage {...props} />}
        </div>
        <div className="qi-stream">
          <article className="qi-report">
            {(
              [
                ['Description', t.description],
                ['Steps to reproduce', t.steps],
                ['Expected result', t.expected],
                ['Actual result', t.actual],
              ] as const
            ).map(
              ([label, value]) =>
                value && (
                  <section key={label}>
                    <h3>{label}</h3>
                    <p>{value}</p>
                  </section>
                ),
            )}
          </article>
          <Vote {...props} />
          <Activity {...props} />
        </div>
      </div>
      <Composer {...props} jump={jump} />
    </>
  )
}

type Presentation = Props & { inline?: boolean; rememberFocus?: () => void; restoreFocus?: () => void }
function Content(props: Presentation) {
  const { id, send, changed, close, inline, markBusy, markDirty } = props
  const [ticket, setTicket] = useState<TicketDetail>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const drafts = useRef(new Set<string>())
  const request = useRef(0)
  const writing = useRef(false)
  const track: Track = (key, active) => {
    if (active) drafts.current.add(key)
    else drafts.current.delete(key)
    markDirty?.(drafts.current.size > 0)
  }
  const release = useEffectEvent(() => {
    request.current++
    markBusy?.(false)
    markDirty?.(false)
  })
  function refresh() {
    setLoading(true)
    setError('')
    void load()
  }
  async function load() {
    if (id === 'new' || writing.current || loading) return
    const token = ++request.current
    try {
      const result = await send({ action: 'read', id })
      if (token !== request.current) return
      if (result.issue) setTicket(result.issue)
      else setError(result.error || 'Could not load this ticket.')
    } catch {
      if (token === request.current) setError('Could not load this ticket. Check your connection.')
    } finally {
      if (token === request.current) setLoading(false)
    }
  }
  const read = useEffectEvent((initial: boolean) => {
    if (initial || (!document.hidden && !error)) void load()
  })
  useEffect(() => {
    if (id === 'new') return () => release()
    read(true)
    const update = () => read(false)
    const timer = window.setInterval(update, 45000)
    window.addEventListener('focus', update)
    return () => {
      release()
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [id])
  async function copyLink() {
    if (id === 'new') return
    const url = location.origin + '/#issue=' + id
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Ticket link copied.')
    } catch {
      window.prompt('Copy this ticket link', url)
    }
  }

  function dismiss() {
    if (writing.current) return
    if ((inline && markDirty) || !drafts.current.size || window.confirm('Discard unsaved changes?'))
      close()
  }
  const submit: Submit = async (form, action) => {
    if (writing.current) return false
    if (form.querySelector('[data-loading=true], .qi-error')) {
      setError('Finish attaching the screenshot or dismiss the image error first.')
      return false
    }
    for (const field of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input[required],textarea[required]',
    )) {
      if (field.value.trim().length < Math.max(field.minLength, 1)) {
        field.setCustomValidity(
          'Enter at least ' + Math.max(field.minLength, 1) + ' non-space characters.',
        )
        field.reportValidity()
        field.setCustomValidity('')
        return false
      }
    }

    const token = ++request.current
    writing.current = true
    markBusy?.(true)
    setLoading(false)
    setBusy(true)
    setError('')
    try {
      const result = await send(action)
      if (token !== request.current) return false
      if (!result.issue) {
        setError(result.error || 'Could not save this ticket.')
        return false
      }
      if (action.action === 'create') track('create', false)
      setTicket(result.issue)
      changed(result.issue.id)
      return true
    } catch {
      if (token === request.current)
        setError('Could not confirm the update. Check your connection and refresh before trying again.')
      return false
    } finally {
      if (token === request.current) {
        writing.current = false
        setBusy(false)
        markBusy?.(false)
      }
    }
  }
  let body: ReactNode
  if (id === 'new') body = <Create {...props} submit={submit} track={track} />
  else if (ticket) body = <Detail {...props} ticket={ticket} submit={submit} track={track} />
  else if (!error)
    body = (
      <div role="status" className="qi-empty">
        <LoaderCircle />
        Loading ticket…
      </div>
    )
  const heading = id === 'new' ? 'New ticket' : '#GB-' + id
  const Icon = ticket ? icons[ticket.kind] : undefined
  const layout = (
    <>
      <header className="qi-head">
        {inline && (
          <button
            className="qi-back"
            type="button"
            onClick={dismiss}
            disabled={busy}
            aria-label="Back to issues"
          >
            <ArrowLeft />
            <span>Back to issues</span>
          </button>
        )}
        {inline ? <h2>{heading}</h2> : <Dialog.Title>{heading}</Dialog.Title>}
        {ticket && Icon && (
          <span className="qi-kind">
            <Icon />
            {ticket.kind}
          </span>
        )}
        <div className="qi-tools">
          {busy && (
            <span role="status" className="qi-saving" aria-label="Saving ticket">
              <LoaderCircle />
              <span>Saving…</span>
            </span>
          )}
          {id !== 'new' && ticket && (
            <>
              <button
                type="button"
                className="qi-icon"
                onClick={refresh}
                disabled={loading || busy}
                aria-label="Refresh ticket"
                title="Refresh ticket"
              >
                {loading ? <LoaderCircle /> : <RefreshCw />}
              </button>
              <button
                type="button"
                className="qi-icon"
                onClick={copyLink}
                aria-label="Copy ticket link"
                title="Copy ticket link"
              >
                <Link2 />
              </button>
            </>
          )}
          <button
            type="button"
            className="qi-icon qi-close"
            disabled={busy}
            onClick={dismiss}
            aria-label="Close ticket"
            title="Close ticket"
          >
            <X />
          </button>
        </div>
      </header>
      {error && (
        <div className="qi-error" role="alert">
          <CircleAlert />
          <span>{error}</span>
          {id !== 'new' && (
            <button type="button" onClick={refresh} disabled={loading}>
              <RefreshCw />
              Reload
            </button>
          )}
          {(ticket || id === 'new') && (
            <button type="button" aria-label="Dismiss error" onClick={() => setError('')}>
              <X />
            </button>
          )}
        </div>
      )}
      <div
        className="qi-body"
        inert={busy}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.key !== 'Enter' || (!e.ctrlKey && !e.metaKey)) return
          const form = (e.target as HTMLElement).closest('form')
          if (form) {
            e.preventDefault()
            form.requestSubmit()
          }
        }}
      >
        {body}
      </div>
    </>
  )
  if (inline)
    return (
      <div
        className="qa-issue qi-pane"
        role="region"
        aria-label={'Ticket ' + heading}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !e.defaultPrevented && !e.nativeEvent.isComposing) dismiss()
        }}
      >
        {layout}
      </div>
    )
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) dismiss()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="qi-overlay" />
        <Dialog.Content
          ref={content}
          className={id === 'new' ? 'qa-issue qi-modal qi-new' : 'qa-issue qi-modal'}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            props.rememberFocus?.()
            content.current?.focus()
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            props.restoreFocus?.()
          }}
          tabIndex={-1}
        >
          {layout}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function IssueDialog(props: Props) {
  const opener = useRef<HTMLElement | null>(null)
  function rememberFocus() {
    if (!opener.current && document.activeElement instanceof HTMLElement)
      opener.current = document.activeElement
  }
  function restoreFocus() {
    if (!document.querySelector('.qi-modal')) opener.current?.focus({ preventScroll: true })
  }
  return <Content key={props.id} {...props} rememberFocus={rememberFocus} restoreFocus={restoreFocus} />
}

export function IssuePane(props: Props & { id: number }) {
  return <Content key={props.id} {...props} inline />
}
