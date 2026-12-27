'use client'

import { toast } from 'sonner'
import { Attachments, evidence } from './attachments'
import { MentionBox, Similar } from './social'
import { TicketContext, TicketReport, Activity } from './ticket-thread'
import { assignmentOptions, replyDraft } from '../lib/ticket-view'
import * as Dialog from '@radix-ui/react-dialog'
import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
  type RefObject,
} from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Bug,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardList,
  Lightbulb,
  Link2,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  SendHorizontal,
  SlidersHorizontal,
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
  navigation?: ReactNode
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

function text(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim()
}

function Create({
  game,
  viewer,
  send,
  submit,
  track,
}: Pick<Props, 'game' | 'viewer' | 'send'> & { submit: Submit; track: Track }) {
  const [kind, setKind] = useState<Kind>('Bug')
  const [selected, setSelected] = useState(game)
  const [title, setTitle] = useState('')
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
        evidence: evidence(data),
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
          <select name="game" required value={selected} onChange={(e) => setSelected(e.target.value)}>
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
            value={title}
            onChange={(e) => setTitle(e.target.value)}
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
        <Similar game={selected} title={title} send={send} />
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
        <Attachments track={track} />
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
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (!saved) return
    const timeout = window.setTimeout(() => setSaved(false), 3000)
    return () => window.clearTimeout(timeout)
  }, [saved])
  const values = draft?.values ?? current
  const { eligible, inactive } = assignmentOptions(members, ticket.assignee)
  const conflicts =
    draft && (Object.keys(current) as (keyof Settings)[]).some((k) => current[k] !== draft.base[k])
  function update(fields: Partial<Settings>) {
    const next = { ...values, ...fields }
    const base = draft?.base ?? current
    const changed = (Object.keys(base) as (keyof Settings)[]).some((k) => next[k] !== base[k])
    setDraft(changed ? { base, values: next } : undefined)
    track('manage', changed || !!note)
    setSaved(false)
  }
  function reset(preserveNote = false) {
    setDraft(undefined)
    if (!preserveNote) setNote('')
    setSaved(false)
    track('manage', preserveNote && !!note)
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (conflicts) return
    if (!draft) return
    if (
      values.status === 'Done' &&
      current.status === 'Ready for QA' &&
      !window.confirm('Close GB-' + ticket.id + ' without waiting for three passing votes?')
    )
      return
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
    void submit(e.currentTarget, changes).then((ok) => {
      if (ok) {
        reset()
        setSaved(true)
      }
    })
  }
  return (
    <section className="qi-manage" aria-label="Manage ticket">
      <h3>
        Ticket details
        <small role="status" data-saved={saved || undefined}>
          {draft || note ? 'Unsaved' : saved ? 'Saved' : ''}
        </small>
      </h3>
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
                {inactive && (
                  <option disabled value={inactive.id}>
                    {inactive.username}
                  </option>
                )}
                {eligible.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.username}
                  </option>
                ))}
              </select>
            </label>
          ) : ticket.assignee ? (
            <div className="qi-static">
              <span>Assignee</span>
              <strong>{ticket.assignee.username}</strong>
            </div>
          ) : (
            <label className="qi-claim">
              <input
                type="checkbox"
                checked={values.assignee === viewer.id}
                onChange={(e) => update({ assignee: e.target.checked ? viewer.id : '' })}
              />
              <UserPlus />
              Assign to me
            </label>
          )}
        </div>
        {(draft || note) && (
          <>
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
            {!draft && note && (
              <p role="alert">Change a ticket field first, or post your note as a comment.</p>
            )}
            <div className="qi-actions">
              {(draft || note) && (
                <button type="button" onClick={() => reset()}>
                  Reset
                </button>
              )}
              <button className="qi-primary" disabled={!!conflicts || !draft}>
                Save changes
              </button>
            </div>
          </>
        )}
      </form>
    </section>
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

const commentLimit = 2000
type ComposerHandle = { reply: (username: string) => void }

function Composer({
  ticket,
  members,
  viewer,
  submit,
  track,
  afterPost,
  ref,
}: Pick<DetailProps, 'ticket' | 'submit' | 'track' | 'members' | 'viewer'> & {
  afterPost: () => void
  ref: RefObject<ComposerHandle | null>
}) {
  const [reset, setReset] = useState(0)
  const [note, setNote] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  function write(value: string) {
    setNote(value)
    track('comment', !!value)
  }
  // Keep typing local to the editor, even on tickets with large evidence threads.
  useImperativeHandle(ref, () => ({
    reply(username) {
      const next = replyDraft(note, username)
      if (next.length > commentLimit) {
        toast.error('Shorten your draft to add this mention.')
        return
      }
      write(next)
      input.current?.focus({ preventScroll: true })
      requestAnimationFrame(() => input.current?.setSelectionRange(next.length, next.length))
    },
  }))
  async function comment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const ok = await submit(e.currentTarget, {
      action: 'comment',
      id: ticket.id,
      note: note.trim(),
      evidence: evidence(data),
    })
    if (!ok) return
    setReset((n) => n + 1)
    write('')
    track('file', false)
    afterPost()
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }))
  }
  return (
    <form className="qi-composer" onSubmit={comment}>
      <Attachments key={reset} track={track} />
      <MentionBox
        input={input}
        people={[ticket.reporter, ...members, ...ticket.activity.map((e) => e.actor)]}
        self={viewer.id}
        name="note"
        aria-label="Add a comment"
        rows={1}
        required
        maxLength={commentLimit}
        placeholder="Comment or @mention…"
        value={note}
        write={write}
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
  const [details, showDetails] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [search, setSearch] = useState('')
  const composer = useRef<ComposerHandle>(null)
  const thread = useRef<HTMLDivElement>(null)
  const follow = useRef(false)
  const latest = t.activity.reduce((id, event) => Math.max(id, event.id), 0)
  const previous = useRef(latest)
  const game = games.find((g) => g.id === t.game)
  function reply(username: string) {
    composer.current?.reply(username)
  }
  function jump() {
    const el = thread.current
    if (el) {
      el.scrollTop = el.scrollHeight
      follow.current = true
    }
    if (!search.trim()) setWaiting(false)
  }
  function showLatest() {
    setSearch('')
    setWaiting(false)
    requestAnimationFrame(jump)
  }
  const update = useEffectEvent(() => {
    if (previous.current === latest) return
    previous.current = latest
    if (search.trim()) setWaiting(true)
    else if (follow.current && thread.current?.clientHeight) jump()
    else if (thread.current && thread.current.scrollHeight > thread.current.clientHeight + 30)
      setWaiting(true)
  })
  useEffect(() => {
    const frame = requestAnimationFrame(() => update())
    return () => cancelAnimationFrame(frame)
  }, [latest])
  return (
    <div className="qi-dossier" data-screen={details ? 'details' : 'thread'}>
      <div className="qi-switch" role="group" aria-label="Ticket view">
        <button type="button" aria-pressed={!details} onClick={() => showDetails(false)}>
          <MessageCircle />
          Conversation <span>{t.comments}</span>
        </button>
        <button type="button" aria-pressed={details} onClick={() => showDetails(true)}>
          <SlidersHorizontal />
          Details
        </button>
      </div>
      <div className="qi-conversation">
        <div
          className="qi-scroll qi-view"
          ref={thread}
          onScroll={(e) => {
            const el = e.currentTarget
            follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30
            if (follow.current && !search.trim()) setWaiting(false)
          }}
        >
          <div className="qi-summary">
            <div className="qi-tags">
              <span className="qi-game">{game?.name ?? t.game}</span>
              <span className="qi-compact-kind">{t.kind}</span>
              <span data-stage={t.status}>{t.status}</span>
            </div>
            <h2 dir="auto">{t.title}</h2>
            <div className="qi-tags qi-basics">
              <span data-priority={t.priority}>{t.priority} priority</span>
              <span>{t.platform}</span>
              {t.build && <span>Build {t.build}</span>}
            </div>
            <div className="qi-owner-line">
              <span>{t.assignee ? 'Assigned to ' + t.assignee.username : 'Unassigned'}</span>
              {t.dueDate && t.status !== 'Done' && (
                <time dateTime={t.dueDate} data-late={t.dueDate < new Date().toISOString().slice(0, 10)}>
                  Due{' '}
                  {new Date(t.dueDate).toLocaleDateString('en-US', {
                    dateStyle: 'medium',
                    timeZone: 'UTC',
                  })}
                </time>
              )}
            </div>
          </div>
          <div className="qi-stream">
            <TicketReport ticket={t} reply={t.reporter.id === viewer.id ? undefined : reply} />
            <Vote {...props} />
            <Activity
              ticket={t}
              viewer={viewer}
              jump={jump}
              reply={reply}
              search={search}
              setSearch={setSearch}
            />
          </div>
        </div>
        {waiting && (
          <button type="button" className="qi-arrival" onClick={showLatest}>
            <ArrowDown />
            New activity
          </button>
        )}
        <Composer {...props} ref={composer} afterPost={showLatest} />
      </div>
      <aside aria-label="Ticket details" className="qi-scroll qi-side">
        {viewer.role !== 'Tester' ? (
          <Manage {...props} />
        ) : (
          <section>
            <h3>Ticket details</h3>
            <dl className="qt-facts">
              <div>
                <dt>Status</dt>
                <dd>{t.status}</dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>{t.priority}</dd>
              </div>
              <div>
                <dt>Assignee</dt>
                <dd>{t.assignee?.username ?? 'Unassigned'}</dd>
              </div>
              <div>
                <dt>Due date</dt>
                <dd>{t.dueDate || 'None'}</dd>
              </div>
            </dl>
          </section>
        )}
        <TicketContext ticket={t} />
      </aside>
    </div>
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
    if (inline) content.current?.focus({ preventScroll: true })
    read(true)
    const update = () => read(false)
    const timer = window.setInterval(update, 45000)
    window.addEventListener('focus', update)
    return () => {
      release()
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [id, inline])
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
      setError('Finish preparing your files or dismiss the attachment error first.')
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
            <span>Back</span>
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
          {props.navigation && (
            <fieldset className="qi-navigation" aria-label="Browse tickets" disabled={busy}>
              {props.navigation}
            </fieldset>
          )}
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
        tabIndex={-1}
        ref={content}
        role="region"
        aria-label={'Ticket ' + heading}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !e.defaultPrevented && !e.nativeEvent.isComposing) {
            e.stopPropagation()
            dismiss()
          }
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
          onEscapeKeyDown={(e) => {
            // Radix watches Escape in the capture phase, ahead of nested editors.
            if (
              e.target instanceof HTMLElement &&
              e.target.closest('.qi-history-search, .qt-mention-box:has(.qt-options)')
            )
              e.preventDefault()
          }}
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
