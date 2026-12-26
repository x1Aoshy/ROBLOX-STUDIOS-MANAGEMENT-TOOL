'use client'

import { toast } from 'sonner'
import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type FormEvent } from 'react'
import {
  ArrowUpRight,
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
}
type Submit = (form: HTMLFormElement, action: IssueAction) => Promise<boolean>
type DetailProps = Pick<Props, 'members' | 'viewer'> & { ticket: TicketDetail; submit: Submit }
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

function Screenshot() {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  function clear() {
    if (input.current) input.current.value = ''
    setPreview('')
    setError('')
  }
  async function select(file: File) {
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
          disabled={loading}
          data-loading={loading}
          onClick={() => input.current?.click()}
        >
          <ImagePlus />
          {loading ? 'Checking image…' : 'Add screenshot'} <small>PNG, JPEG or WebP · 2 MB max</small>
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

function Create({ game, viewer, submit }: Pick<Props, 'game' | 'viewer'> & { submit: Submit }) {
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
    <form className="qi-create" onSubmit={create}>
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

function Manage({ viewer, members, ticket, submit }: DetailProps) {
  const admin = viewer.role === 'Admin'
  const canClaim = !admin && !ticket.assignee
  const [selected, setSelected] = useState(ticket.assignee?.id ?? '')
  const [unchanged, setUnchanged] = useState(false)
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const status = text(data, 'status') as Stage
    const priority = text(data, 'priority') as Priority
    const dueDate = text(data, 'dueDate') || null
    const assignee = selected || null
    const note = text(data, 'note')
    const changes: Extract<IssueAction, { action: 'change' }> = {
      action: 'change',
      id: ticket.id,
      version: ticket.version,
    }
    if (status !== ticket.status) changes.status = status
    if (priority !== ticket.priority) changes.priority = priority
    if (dueDate !== ticket.dueDate) changes.dueDate = dueDate
    if (assignee !== (ticket.assignee?.id ?? null)) changes.assignee = assignee
    if (
      changes.status === undefined &&
      changes.priority === undefined &&
      changes.dueDate === undefined &&
      changes.assignee === undefined
    ) {
      setUnchanged(true)
      return
    }
    if (note) changes.note = note
    const panel = e.currentTarget.closest('details')
    void submit(e.currentTarget, changes).then((ok) => {
      if (ok && panel) panel.open = false
    })
  }
  return (
    <details className="qi-details">
      <summary>
        <SlidersHorizontal />
        Manage ticket
        <ChevronDown />
      </summary>
      <form className="qi-stack" onSubmit={save} onChange={() => setUnchanged(false)}>
        <div className="qi-fields qi-two">
          <label>
            Status
            <select name="status" defaultValue={ticket.status}>
              {statuses
                .filter((s) => admin || s !== 'Done' || ticket.status === 'Done')
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue={ticket.priority}>
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Due date
            <input type="date" name="dueDate" defaultValue={ticket.dueDate ?? ''} />
          </label>
          {admin ? (
            <label>
              Assignee
              <select value={selected} onChange={(e) => setSelected(e.target.value)}>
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
            canClaim && (
              <label className="qi-claim">
                <input
                  type="checkbox"
                  checked={!!selected}
                  onChange={(e) => setSelected(e.target.checked ? viewer.id : '')}
                />
                <UserPlus />
                Assign to me
              </label>
            )
          )}
        </div>
        <label>
          Change note <small>Optional</small>
          <textarea name="note" rows={2} maxLength={500} />
        </label>
        {unchanged && <p role="alert">Change a ticket field first, or post your note as a comment.</p>}
        <button className="qi-primary">Save changes</button>
      </form>
    </details>
  )
}

function Vote({ ticket, submit }: Pick<DetailProps, 'ticket' | 'submit'>) {
  const [verdict, setVerdict] = useState<'pass' | 'fail'>()
  return (
    <section className="qi-vote qi-stack">
      <h3>QA round {ticket.round}</h3>
      <div className="qi-score">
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
            if (verdict)
              void submit(e.currentTarget, {
                action: 'vote',
                id: ticket.id,
                round: ticket.round,
                verdict,
                note: text(new FormData(e.currentTarget), 'note'),
              })
          }}
        >
          <p>Three passes close the ticket. Three failures reopen it. You can vote once per round.</p>
          <fieldset className="qi-choices">
            <legend>Test result</legend>
            <label>
              <input type="radio" name="verdict" value="pass" onChange={() => setVerdict('pass')} />
              <Check />
              Pass
            </label>
            <label>
              <input type="radio" name="verdict" value="fail" onChange={() => setVerdict('fail')} />
              <X />
              Fail
            </label>
          </fieldset>
          {verdict && (
            <>
              <label>
                {verdict === 'fail' ? (
                  'What failed?'
                ) : (
                  <>
                    Test notes <small>Optional</small>
                  </>
                )}
                <textarea required={verdict === 'fail'} name="note" rows={2} maxLength={500} />
              </label>
              <button className="qi-primary">Submit {verdict} vote</button>
            </>
          )}
        </form>
      )}
    </section>
  )
}

function Activity({ ticket, submit }: Pick<DetailProps, 'ticket' | 'submit'>) {
  const [reset, setReset] = useState(0)
  const events = [...ticket.activity].sort((a, b) => a.id - b.id)
  const end = useRef<HTMLDivElement>(null)
  async function comment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const ok = await submit(e.currentTarget, {
      action: 'comment',
      id: ticket.id,
      note: text(data, 'note'),
      evidence: text(data, 'evidence') || undefined,
    })
    if (ok) {
      setReset((n) => n + 1)
      requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'nearest' }))
    }
  }
  return (
    <section className="qi-stack">
      <h3>
        <MessageCircle />
        Activity
      </h3>
      <ol className="qi-events">
        {events.map((event) => (
          <li key={event.id}>
            <div className="qi-avatar" aria-hidden>
              {event.actor.username.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="qi-who">
                <strong>{event.actor.username}</strong> {actions[event.action]}{' '}
                <time dateTime={event.at}>
                  {new Date(event.at).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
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
                </a>
              )}
            </div>
          </li>
        ))}
      </ol>
      <form className="qi-stack" key={reset} onSubmit={comment}>
        <label>
          Add a comment
          <textarea
            name="note"
            rows={3}
            required
            maxLength={2000}
            placeholder="Share an update or ask a question…"
          />
        </label>
        <Screenshot />
        <button className="qi-primary">
          <SendHorizontal />
          Post comment
        </button>
      </form>
      <div ref={end} />
    </section>
  )
}

function Detail(props: DetailProps) {
  const { ticket: t, viewer } = props
  return (
    <div className="qi-scroll qi-stack qi-view">
      <div>
        <div className="qi-kicker">
          {games.find((g) => g.id === t.game)?.name} · {t.kind}
        </div>
        <h2>{t.title}</h2>
        <div className="qi-tags">
          <span>{t.status}</span>
          <span>{t.priority} priority</span>
          <span>{t.platform}</span>
          {t.build && <span>Build {t.build}</span>}
        </div>
      </div>
      <dl className="qi-meta">
        <div>
          <dt>Reporter</dt>
          <dd>{t.reporter.username}</dd>
        </div>
        <div>
          <dt>Assignee</dt>
          <dd>{t.assignee?.username ?? 'Unassigned'}</dd>
        </div>
        <div>
          <dt>Due date</dt>
          <dd>{t.dueDate ?? 'None'}</dd>
        </div>
      </dl>
      {viewer.role !== 'Tester' && (
        <Manage {...props} key={[t.status, t.priority, t.dueDate, t.assignee?.id].join(':')} />
      )}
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
      {t.status === 'Ready for QA' && <Vote {...props} key={t.round} />}
      <Activity {...props} />
    </div>
  )
}

function Content(props: Props & { rememberFocus: () => void; restoreFocus: () => void }) {
  const { id, send, changed, close } = props
  const [ticket, setTicket] = useState<TicketDetail>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const content = useRef<HTMLDivElement>(null)
  const read = useEffectEvent((id: number) => send({ action: 'read', id }))
  useEffect(() => {
    if (id === 'new') return
    let ignore = false
    read(id)
      .then((result) => {
        if (ignore) return
        if (result.issue) setTicket(result.issue)
        else setError(result.error || 'Could not load this ticket.')
      })
      .catch(() => {
        if (!ignore) setError('Could not load this ticket. Check your connection.')
      })
    return () => {
      ignore = true
    }
  }, [id, reload])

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
  function discard() {
    return (
      !content.current?.querySelector('form[data-dirty]') || window.confirm('Discard unsaved changes?')
    )
  }
  const submit: Submit = async (form, action) => {
    if (busy) return false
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
    setBusy(true)
    setError('')
    try {
      const result = await send(action)
      if (!result.issue) {
        setError(result.error || 'Could not save this ticket.')
        return false
      }
      delete form.dataset.dirty
      setTicket(result.issue)
      changed(result.issue.id)
      return true
    } catch {
      setError('Could not confirm the update. Check your connection and refresh before trying again.')
      return false
    } finally {
      setBusy(false)
    }
  }
  let body: ReactNode
  if (id === 'new') body = <Create {...props} submit={submit} />
  else if (ticket) body = <Detail {...props} ticket={ticket} submit={submit} />
  else if (!error)
    body = (
      <div role="status" className="qi-empty">
        <LoaderCircle />
        Loading ticket…
      </div>
    )
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy && discard()) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="qi-overlay" />
        <Dialog.Content
          ref={content}
          className="qa-issue"
          aria-describedby={undefined}
          onChange={(e) => {
            const form = (e.target as HTMLElement).closest('form')
            if (form) form.dataset.dirty = 'true'
          }}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            props.rememberFocus()
            content.current?.focus()
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            props.restoreFocus()
          }}
          tabIndex={-1}
        >
          <header className="qi-head">
            <Dialog.Title>{id === 'new' ? 'New ticket' : 'GB-' + id}</Dialog.Title>
            {busy && (
              <span role="status">
                <LoaderCircle />
                Saving…
              </span>
            )}
            {!busy && ticket && id !== 'new' && (
              <button
                className="qi-icon"
                onClick={copyLink}
                aria-label="Copy ticket link"
                title="Copy ticket link"
              >
                <Link2 />
              </button>
            )}
            <Dialog.Close asChild>
              <button className="qi-icon" disabled={busy} aria-label="Close ticket">
                <X />
              </button>
            </Dialog.Close>
          </header>
          {error && (
            <div className="qi-error" role="alert">
              <CircleAlert />
              {error}
              {id !== 'new' && (
                <button
                  type="button"
                  onClick={() => {
                    if (discard()) {
                      setTicket(undefined)
                      setError('')
                      setReload((r) => r + 1)
                    }
                  }}
                >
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
          <div className="qi-body" inert={busy}>
            {body}
          </div>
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
    if (!document.querySelector('.qa-issue')) opener.current?.focus({ preventScroll: true })
  }
  return <Content key={props.id} {...props} rememberFocus={rememberFocus} restoreFocus={restoreFocus} />
}
