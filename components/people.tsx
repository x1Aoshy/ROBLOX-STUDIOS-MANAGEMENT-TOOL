import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { TesterHistory } from './inbox'
import {
  AlertCircle,
  ArrowUpRight,
  Ban,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  Eye,
  EyeOff,
  Gamepad2,
  KeyRound,
  Link2,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import type { Person, Reply, Send, Tester } from '@/lib/model'

type Directory = { testers: Tester[]; members: Person[] }
type Action = { action: 'invite' } | { action: 'reissue' | 'disable'; person: Tester }
type Result = { name: string; url: string; expires?: string | null }
const states = ['Active', 'Invited', 'Expired', 'Disabled'] as const
const stamp = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})
const format = (time: string) => <time dateTime={time}>{stamp.format(new Date(time))}</time>
const networkError = 'Could not confirm the request. Refresh the directory to check its status.'
function directory(reply: Reply): Directory | undefined {
  return reply.testers && reply.members ? { testers: reply.testers, members: reply.members } : undefined
}

function InviteLink({ result, close }: { result: Result; close: () => void }) {
  const [visible, show] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(result.url)
      setCopied(true)
      setError(false)
    } catch {
      setCopied(false)
      setError(true)
    }
  }
  return (
    <>
      <div className="qp-symbol qp-success">
        <Check size={23} />
      </div>
      <Dialog.Title ref={heading} tabIndex={-1}>
        Invite link ready
      </Dialog.Title>
      <Dialog.Description>
        Share this single-use link privately with <strong>{result.name}</strong>. It won’t be shown again
        after you close this window.
      </Dialog.Description>
      <div className="qp-link">
        <div>
          <LockKeyhole size={16} />
          Private link
          <button
            type="button"
            aria-expanded={visible}
            aria-controls="qp-url"
            onClick={() => show(!visible)}
          >
            {visible ? (
              <>
                <EyeOff size={16} />
                Hide
              </>
            ) : (
              <>
                <Eye size={16} />
                Show
              </>
            )}
          </button>
        </div>
        <div id="qp-url" hidden={!visible}>
          {visible && <code tabIndex={0}>{result.url}</code>}
        </div>
        <p>
          <Clock3 size={15} />
          <span>Expires {result.expires ? format(result.expires) : 'in 48 hours'}</span>
        </p>
      </div>
      {error && (
        <p className="qp-warning" role="alert">
          Clipboard unavailable. Choose Show, then select and copy the link manually.
        </p>
      )}
      <div className="qp-buttons">
        <button type="button" onClick={close}>
          Done
        </button>
        <button type="button" className="qp-primary" onClick={copy}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
          <span role="status">{copied ? 'Copied' : 'Copy link'}</span>
        </button>
      </div>
    </>
  )
}

function Manage({
  action,
  send,
  save,
  close,
  restore,
}: {
  action: Action
  send: Send
  save: (next: Directory, status: string) => void
  close: () => void
  restore: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result>()
  const [username, setName] = useState('')
  const cancel = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const person = action.action === 'invite' ? undefined : action.person
  const block = action.action === 'disable'
  const title = block ? 'Disable tester' : person ? 'Reissue invite' : 'Invite tester'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const name = person?.username ?? username.trim()
    if (!person && !/^[a-zA-Z0-9_.-]{2,32}$/.test(name)) {
      setError('Enter 2–32 letters, numbers, periods, hyphens or underscores.')
      input.current?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      const reply = await send(
        action.action === 'invite'
          ? { action: 'invite', username: name }
          : { action: action.action, id: action.person.id },
      )
      const next = directory(reply)
      if (reply.error || !next) {
        setError(reply.error || networkError)
        return
      }
      if (block) {
        save(next, name + ' was disabled.')
        close()
        return
      }
      save(next, '')
      if (!reply.invite) {
        setError(
          'No link was returned. Close this window and check the tester’s status before reissuing.',
        )
        return
      }
      const tester = next.testers.find((t) =>
        person ? t.id === person.id : t.username.toLowerCase() === name.toLowerCase(),
      )
      setResult({ name: tester?.username ?? name, url: reply.invite, expires: tester?.expires })
    } catch {
      setError(networkError)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="qp-shade" />
        <Dialog.Content
          className="qa-people qp-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            ;(person ? cancel : input).current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            restore()
          }}
          onInteractOutside={(event) => {
            if (busy || result) event.preventDefault()
          }}
        >
          <Dialog.Close className="qp-close" disabled={busy} aria-label="Close">
            <X size={18} />
          </Dialog.Close>
          {result ? (
            <InviteLink result={result} close={close} />
          ) : (
            <>
              <div className={'qp-symbol' + (person ? ' qp-caution' : '')}>
                {block ? <Ban size={22} /> : person ? <KeyRound size={22} /> : <UserPlus size={22} />}
              </div>
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Description>
                {person ? (
                  <>
                    {block ? (
                      <>
                        Disable <strong>{person.username}</strong> immediately? This signs them out,
                        revokes their password and cancels any pending invite.
                      </>
                    ) : (
                      <>
                        Create a new invite for <strong>{person.username}</strong>? This immediately
                        invalidates the current password, active sessions and any previous invite link.
                      </>
                    )}
                  </>
                ) : (
                  'Create a single-use link for a tester to set their own password. It expires in 48 hours.'
                )}
              </Dialog.Description>
              <form onSubmit={submit}>
                {!person && (
                  <label>
                    Username
                    <input
                      ref={input}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={username}
                      minLength={2}
                      maxLength={32}
                      required
                      disabled={busy}
                      aria-describedby="qp-username"
                      onChange={(e) => {
                        setName(e.target.value)
                        setError('')
                      }}
                    />
                    <small id="qp-username">
                      Use 2–32 letters, numbers, periods, hyphens or underscores.
                    </small>
                  </label>
                )}
                {person && (
                  <p className="qp-warning">
                    <AlertCircle size={17} />
                    {block
                      ? 'They will need a new invitation to regain access.'
                      : 'The new link expires in 48 hours and can only be used once.'}
                  </p>
                )}
                {error && (
                  <p className="qp-warning" role="alert">
                    {error}
                  </p>
                )}
                <div className="qp-buttons">
                  <button ref={cancel} type="button" disabled={busy} onClick={close}>
                    Cancel
                  </button>
                  <button className="qp-primary" type="submit" disabled={busy}>
                    {busy ? (
                      'Saving…'
                    ) : person ? (
                      title
                    ) : (
                      <>
                        <Link2 size={16} />
                        Create link
                      </>
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function People({ send }: { send: Send }) {
  const [data, setData] = useState<Directory>()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [action, setAction] = useState<Action>()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [version, reload] = useState(0)
  const [loaded, markLoaded] = useState(-1)
  const busy = loaded !== version
  const trigger = useRef<HTMLButtonElement | null>(null)
  const invite = useRef<HTMLButtonElement>(null)
  const read = useEffectEvent(() => send({ action: 'team' }))
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const reply = await read()
        if (!active) return
        const next = directory(reply)
        if (!next || reply.error) setError(reply.error || 'Could not load testers.')
        else {
          setData(next)
          setError('')
        }
      } catch {
        if (active) setError('Could not load testers. Check your connection and retry.')
      } finally {
        if (active) markLoaded(version)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [version])
  function refresh() {
    setStatus('')
    reload((n) => n + 1)
  }
  function manage(button: HTMLButtonElement, op: Action) {
    trigger.current = button
    setStatus('')
    setAction(op)
  }
  const testers = data?.testers ?? []
  const query = search.trim().toLowerCase()
  const visible = testers.filter(
    (t) => (!filter || t.status === filter) && t.username.toLowerCase().includes(query),
  )
  return (
    <section className="qa-people qp-directory" aria-label="Tester directory">
      <div className="qp-heading">
        <h1>Testers</h1>
        <button
          type="button"
          ref={invite}
          className="qp-primary"
          disabled={busy}
          onClick={(event) => manage(event.currentTarget, { action: 'invite' })}
        >
          <UserPlus size={17} />
          Invite tester
        </button>
      </div>
      <div className="qp-panel">
        <div className="qp-toolbar">
          <div className="qp-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Search testers"
              placeholder="Search testers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <label className="qp-filter">
            <select
              aria-label="Filter by status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All statuses{data ? ' (' + testers.length + ')' : ''}</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s} ({testers.filter((t) => t.status === s).length})
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
          <button
            type="button"
            aria-label="Refresh testers"
            title="Refresh testers"
            disabled={busy}
            onClick={refresh}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        {error && (
          <p className="qp-warning" role="alert">
            {error}
            <button type="button" disabled={busy} onClick={refresh}>
              Retry
            </button>
          </p>
        )}
        {status && (
          <p className="qp-confirm" role="status">
            <Check size={17} />
            {status}
          </p>
        )}
        <div aria-busy={busy}>
          {!data ? (
            busy && (
              <p className="qp-empty" role="status">
                Loading testers…
              </p>
            )
          ) : !visible.length ? (
            <div className="qp-empty">
              {testers.length ? (
                <>
                  <Search size={26} />
                  <h2>No matching testers</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setFilter('')
                    }}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                <>
                  <span className="qp-symbol">
                    <Gamepad2 size={28} />
                  </span>
                  <h2>No testers yet</h2>
                  <p>Invite your first tester to report bugs, share feedback and verify fixes.</p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(event) => manage(event.currentTarget, { action: 'invite' })}
                  >
                    <UserPlus size={16} />
                    Invite tester
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="qp-row qp-head" aria-hidden="true">
                <span>Tester</span>
                <span>Status</span>
                <span>Last seen</span>
                <span>Invite expires</span>
                <span>Access</span>
              </div>
              {visible.map((t) => (
                <article key={t.id} className="qp-row">
                  <h2>
                    <span aria-hidden="true">{t.username.slice(0, 2).toUpperCase()}</span>
                    {t.lastSeen ? (
                      <TesterHistory send={send} tester={t.id}>
                        {t.username}
                      </TesterHistory>
                    ) : (
                      t.username
                    )}
                  </h2>
                  <span data-status={t.status}>{t.status}</span>
                  <div>
                    <span>Last seen</span>
                    {t.lastSeen ? format(t.lastSeen) : 'Never'}
                  </div>
                  <div>
                    <span>Invite expires</span>
                    {t.expires && (t.status === 'Invited' || t.status === 'Expired')
                      ? format(t.expires)
                      : '—'}
                  </div>
                  <div className="qp-actions">
                    <button
                      type="button"
                      aria-label={'Reissue invite for ' + t.username}
                      disabled={busy}
                      onClick={(event) => manage(event.currentTarget, { action: 'reissue', person: t })}
                    >
                      <KeyRound size={15} />
                      Reissue
                    </button>
                    {t.status !== 'Disabled' && (
                      <button
                        type="button"
                        aria-label={'Disable ' + t.username}
                        disabled={busy}
                        onClick={(event) =>
                          manage(event.currentTarget, { action: 'disable', person: t })
                        }
                      >
                        <Ban size={15} />
                        Disable
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </>
          )}
        </div>
      </div>
      <div className="qp-staff">
        <ShieldCheck size={20} />
        <p>
          <strong>Studio staff</strong>
          {data && (
            <span>
              <Users size={14} />
              {data.members.length}
            </span>
          )}
        </p>
        <a href="https://panel.gobigstudios.org/#team" target="_blank" rel="noopener noreferrer">
          Manage staff in GoBig <ArrowUpRight size={15} />
        </a>
      </div>
      {action && (
        <Manage
          action={action}
          send={send}
          close={() => setAction(undefined)}
          restore={() => (trigger.current?.isConnected ? trigger.current : invite.current)?.focus()}
          save={(next, message) => {
            setData(next)
            setStatus(message)
            setError('')
          }}
        />
      )}
    </section>
  )
}
