'use client'

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowLeft,
  ArrowUpRight,
  Bug,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FilePlus2,
  Lightbulb,
  LockKeyhole,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { games, kinds, type ArchivedIssue, type Send } from '@/lib/model'

type Props = { send: Send; open: (id: number) => void }
type RecordProps = Props & { row: ArchivedIssue; linked: (ticket: number, game: string) => void }
const icons = { Bug, Feedback: Lightbulb, Task: ClipboardList }
const stamp = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function reference(ref: string) {
  const [source, id] = ref.split(':')
  return (source === 'tasks' ? 'Task #' : 'Report #') + id
}

function date(value: string | null) {
  if (!value) return 'Not recorded'
  const time = Date.parse(value)
  return Number.isFinite(time) ? <time dateTime={value}>{stamp.format(time)}</time> : value
}
function RecordDetails({
  row,
  send,
  open,
  linked,
  setBusy,
  busy,
}: RecordProps & { busy: boolean; setBusy: (value: boolean) => void }) {
  const [editing, setEditing] = useState(false)
  const [game, setGame] = useState('')
  const [title, setTitle] = useState(row.title)
  const [description, setDescription] = useState(row.description)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const gameName = games.find((item) => item.id === row.game)?.name
  const Icon = icons[row.kind]
  useEffect(() => {
    heading.current?.focus()
  }, [editing, created])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !editing || row.ticket !== null) return
    const name = title.trim()
    const note = description.trim()
    if (!games.some((item) => item.id === game)) return setError('Choose a game for this task.')
    if (name.length < 3 || name.length > 140) return setError('Use 3–140 characters for the task title.')
    if (note.length < 5 || note.length > 4000)
      return setError('Use 5–4,000 characters for the task description.')
    setBusy(true)
    setError('')
    try {
      const result = await send({
        action: 'migrate',
        ref: row.ref,
        game,
        title: name,
        description: note,
      })
      if (!result.issue || result.error) {
        setError(result.error || 'Could not confirm the task. Refresh the archive before trying again.')
        return
      }
      linked(result.issue.id, result.issue.game)
      setCreated(true)
      setEditing(false)
    } catch {
      setError('Could not confirm the task. Refresh the archive before trying again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog.Content
      className="qa-archive ar-dialog"
      onOpenAutoFocus={(e) => {
        e.preventDefault()
        heading.current?.focus()
      }}
    >
      <div className="ar-dialog-top">
        <span className="ar-kind">
          <Icon size={17} />
          {row.kind}
        </span>
        <span>{reference(row.ref)}</span>
        <Dialog.Close disabled={busy} aria-label="Close record">
          <X size={20} />
        </Dialog.Close>
      </div>
      <Dialog.Title tabIndex={-1} ref={heading}>
        {editing ? 'Create internal task' : row.title}
      </Dialog.Title>
      <Dialog.Description className="ar-private">
        <LockKeyhole size={16} aria-hidden="true" />
        <span>
          <strong>Only the studio owner can view this record.</strong> Linked tasks are visible to studio
          staff only. Testers can’t view either.
        </span>
      </Dialog.Description>
      {editing ? (
        <form onSubmit={submit} aria-busy={busy}>
          <p>Choose the game this task belongs to. Your edits apply only to the new task.</p>
          <label>
            Game
            <select disabled={busy} value={game} onChange={(e) => setGame(e.target.value)} required>
              <option value="" disabled>
                Select a game
              </option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>
              Title <small>{title.length} / 140</small>
            </span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
              required
              minLength={3}
              maxLength={140}
            />
          </label>
          <label>
            <span>
              Description <small>{description.length} / 4,000</small>
            </span>
            <textarea
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={busy}
              required
              minLength={5}
              maxLength={4000}
            />
          </label>
          {error && (
            <p role="alert" className="ar-failure">
              {error}
            </p>
          )}
          <div className="ar-actions">
            <button
              type="button"
              disabled={busy}
              className="ar-button"
              onClick={() => {
                setEditing(false)
                setError('')
              }}
            >
              <ArrowLeft size={16} />
              Back to record
            </button>
            <button className="ar-button ar-main" type="submit" disabled={busy}>
              {busy ? 'Creating task…' : 'Confirm and create'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <dl>
            <div>
              <dt>Original status</dt>
              <dd>{row.oldStatus || 'Not recorded'}</dd>
            </div>
            <div>
              <dt>Priority</dt>
              <dd>{row.priority}</dd>
            </div>
            <div>
              <dt>Platform</dt>
              <dd>{row.platform}</dd>
            </div>
            <div>
              <dt>Reported</dt>
              <dd>{date(row.reported)}</dd>
            </div>
            <div>
              <dt>Original due date</dt>
              <dd>{date(row.dueDate)}</dd>
            </div>
            <div>
              <dt>Linked game</dt>
              <dd>{gameName ?? 'Unassigned'}</dd>
            </div>
          </dl>
          <h3>Original description</h3>
          <p className="ar-description">{row.description || 'No description recorded.'}</p>
          {created && (
            <p role="status" className="ar-added">
              Internal task #GB-{row.ticket} created for {gameName}.
            </p>
          )}
          <div className="ar-actions">
            <Dialog.Close className="ar-button">Close</Dialog.Close>
            {row.ticket !== null ? (
              <Dialog.Close className="ar-button ar-main" onClick={() => open(row.ticket!)}>
                View task #GB-{row.ticket}
                <ArrowUpRight size={16} />
              </Dialog.Close>
            ) : (
              <button className="ar-button ar-main" onClick={() => setEditing(true)}>
                <FilePlus2 size={17} />
                Create internal task
              </button>
            )}
          </div>
        </>
      )}
    </Dialog.Content>
  )
}

function ArchiveRow(props: RecordProps) {
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const { row, open } = props
  const Icon = icons[row.kind]
  const ticket = row.ticket
  return (
    <li>
      <Dialog.Root
        open={show}
        onOpenChange={(value) => {
          if (!busy) setShow(value)
        }}
      >
        <Dialog.Trigger className="ar-record">
          <span className="ar-kind" data-kind={row.kind}>
            <Icon size={17} aria-hidden="true" />
            {row.kind}
          </span>
          <span className="ar-summary">
            <b>{row.title}</b>
            <small>
              {reference(row.ref)} · {row.priority} priority · {row.platform}
            </small>
          </span>
          <span className="ar-status">{row.oldStatus || 'Not recorded'}</span>
          <span className="ar-date">{date(row.reported)}</span>
          <ChevronRight className="ar-arrow" size={17} aria-hidden="true" />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="ar-shade" />
          <RecordDetails {...props} busy={busy} setBusy={setBusy} />
        </Dialog.Portal>
      </Dialog.Root>
      {ticket === null ? (
        <span className="ar-unlinked">Unlinked</span>
      ) : (
        <button
          className="ar-view"
          onClick={() => open(ticket)}
          aria-label={'View task #GB-' + ticket + ' for ' + row.title}
        >
          View task <ArrowUpRight size={15} />
        </button>
      )}
    </li>
  )
}

export function Archive({ send, open }: Props) {
  const [rows, setRows] = useState<ArchivedIssue[]>()
  const [kind, setKind] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [completed, setCompleted] = useState(-1)
  const loading = revision !== completed
  const read = useEffectEvent(() => send({ action: 'archive' }))
  useEffect(() => {
    let active = true
    async function fetchRecords() {
      try {
        const reply = await read()
        if (!active) return
        if (reply.archive) {
          setRows(reply.archive)
          setError('')
        } else setError(reply.error || 'Could not load the archive.')
      } catch {
        if (active) setError('Could not reach the archive. Please try again.')
      } finally {
        if (active) setCompleted(revision)
      }
    }
    void fetchRecords()
    return () => {
      active = false
    }
  }, [revision])
  const term = text.trim().toLowerCase()
  const filtered = rows?.filter(
    (row) =>
      (!kind || row.kind === kind) &&
      [
        row.title,
        row.description,
        row.ref,
        reference(row.ref),
        row.ticket === null ? '' : '#GB-' + row.ticket,
        row.oldStatus,
        row.platform,
        row.priority,
        games.find((g) => g.id === row.game)?.name,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term),
  )
  return (
    <section className="qa-archive ar-page" aria-labelledby="ar-title">
      <div className="ar-heading">
        <div>
          <h1 id="ar-title">Archive</h1>
          <p>Review historical records and link them to new internal tasks.</p>
        </div>
        <button className="ar-button" disabled={loading} onClick={() => setRevision((n) => n + 1)}>
          <RefreshCw size={16} aria-hidden="true" />
          Refresh
        </button>
      </div>
      <div className="ar-panel">
        <div className="ar-tools">
          <label className="ar-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search archive"
              placeholder="Search records…"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <label className="ar-filter">
            <select aria-label="Filter by type" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All types</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </label>
          <span role="status">
            {loading
              ? 'Loading records…'
              : rows
                ? filtered?.length + ' of ' + rows.length + ' records'
                : ''}
          </span>
        </div>
        {error && !loading && (
          <p className="ar-failure" role="alert">
            {error}
          </p>
        )}
        {filtered && !!filtered.length && (
          <>
            <div className="ar-columns" aria-hidden="true">
              <span>Type</span>
              <span>Record</span>
              <span>Original status</span>
              <span>Reported</span>
              <span>Internal task</span>
            </div>
            <ul aria-label="Archived records" aria-busy={loading}>
              {filtered.map((row) => (
                <ArchiveRow
                  key={row.ref}
                  row={row}
                  open={open}
                  send={send}
                  linked={(ticket, game) =>
                    setRows((old) =>
                      old?.map((item) => (item.ref === row.ref ? { ...item, ticket, game } : item)),
                    )
                  }
                />
              ))}
            </ul>
          </>
        )}
        {!loading && filtered && !filtered.length && (
          <div className="ar-empty">
            {rows?.length ? (
              <>
                <h2>No matching records</h2>
                <button
                  className="ar-button"
                  onClick={() => {
                    setKind('')
                    setText('')
                  }}
                >
                  Clear filters
                </button>
              </>
            ) : (
              <h2>No archived records</h2>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
