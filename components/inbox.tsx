'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import {
  Bell,
  Gamepad2,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Inbox,
  LoaderCircle,
  MessageSquare,
  RefreshCw,
  UserRoundCheck,
  X,
} from 'lucide-react'
import { games, type Send, type QAHistory, type Notice, type Reply } from '@/lib/model'
import { workspaceHash } from '@/lib/destination'

const stamp = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="qt-scrim" />
      <Dialog.Content className="qt-sheet" aria-describedby={undefined}>
        <header>
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close aria-label={'Close ' + title}>
            <X size={19} />
          </Dialog.Close>
        </header>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  )
}
function destination(n: Notice) {
  return n.issue
    ? '#issue=' + n.issue
    : workspaceHash('#discussion', n.game) + (n.message ? '&message=' + n.message : '')
}
function Dated({ game, at }: { game: string; at: string }) {
  return (
    <small>
      {games.find((g) => g.id === game)?.name} · <time dateTime={at}>{stamp.format(new Date(at))}</time>
    </small>
  )
}
export function Notifications({ send }: { send: Send }) {
  const [open, show] = useState(false)
  const [items, list] = useState<Notice[]>()
  const [unread, count] = useState(0)
  const [assignments, assign] = useState<NonNullable<Reply['assignments']>>([])
  const total = unread + assignments.length
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  const request = useRef(0)
  const pending = useRef(false)
  const refresh = useCallback(
    async (change?: { id: number } | { all: true }) => {
      if (pending.current && !change) return
      pending.current = true
      const ticket = ++request.current
      lock(true)
      const data = await send({ action: 'notices', ...change })
      if (ticket !== request.current) return
      pending.current = false
      lock(false)
      if (data.notices) {
        list(data.notices)
        assign(data.assignments ?? [])
        count(data.unread ?? 0)
        warn('')
      } else warn(data.error || 'Could not refresh notifications.')
    },
    [send],
  )
  useEffect(() => {
    const run = () => {
      if (!document.hidden) void refresh()
    }
    const initial = window.setTimeout(run, 0)
    const timer = window.setInterval(run, 60000)
    document.addEventListener('visibilitychange', run)
    window.addEventListener('qa:result', run)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
      window.removeEventListener('qa:result', run)
    }
  }, [refresh])
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        show(v)
        if (v) void refresh()
      }}
    >
      <Dialog.Trigger
        className="qt-notice-bell"
        title="Notifications"
        aria-label={
          'Notifications' +
          (unread ? ', ' + unread + ' unread' : '') +
          (assignments.length ? ', ' + assignments.length + ' pending playtests' : '')
        }
      >
        <Bell size={19} />
        {total > 0 && <span>{total > 99 ? '99+' : total}</span>}
      </Dialog.Trigger>
      <Sheet title="Notifications">
        <div className="qt-bar">
          <span>{items ? unread + ' unread' : 'Checking…'}</span>
          <button type="button" onClick={() => void refresh({ all: true })} disabled={!unread || busy}>
            <CheckCheck size={16} />
            Mark all read
          </button>
          <button
            type="button"
            aria-label="Refresh notifications"
            onClick={() => void refresh()}
            disabled={busy}
          >
            <RefreshCw size={15} />
          </button>
        </div>
        {error && (
          <p role="alert" className="qt-failed">
            {error}
          </p>
        )}
        <div className="qt-scroll" aria-busy={busy}>
          {assignments.length > 0 && (
            <>
              <h3 className="qt-section-label">Pending playtests · {assignments.length}</h3>
              {assignments.map((task) => (
                <a
                  key={task.id}
                  className="qt-notice"
                  href={workspaceHash('#playtests', task.game) + '&playtest=' + task.id}
                  onClick={() => show(false)}
                >
                  <span>
                    <Gamepad2 size={18} />
                  </span>
                  <div>
                    <p>Assigned to you · {task.version}</p>
                    <strong>{task.name}</strong>
                    <Dated game={task.game} at={task.startsAt} />
                  </div>
                  <ChevronRight size={16} />
                </a>
              ))}
              {!!items?.length && <h3 className="qt-section-label">Mentions and tickets</h3>}
            </>
          )}
          {items?.length === 0 && !assignments.length ? (
            <div className="qt-empty">
              <Inbox size={32} />
              <strong>You’re all caught up</strong>
              <p>Mentions and assignments will show up here.</p>
            </div>
          ) : (
            items?.map((n) => {
              const Icon = n.kind === 'assignment' ? UserRoundCheck : MessageSquare
              return (
                <a
                  className="qt-notice"
                  href={destination(n)}
                  key={n.id}
                  data-unread={!n.read || undefined}
                  onClick={() => {
                    if (!n.read) void refresh({ id: n.id })
                    show(false)
                  }}
                >
                  <span>
                    <Icon size={18} />
                  </span>
                  <div>
                    <p>
                      <b>{n.actor}</b>{' '}
                      {n.kind === 'assignment' ? 'assigned you a ticket' : 'mentioned you'}
                    </p>
                    <strong>
                      {n.issue ? 'GB-' + n.issue + ' · ' : ''}
                      {n.title}
                    </strong>
                    <Dated game={n.game} at={n.at} />
                  </div>
                  {!n.read && <i aria-label="Unread" />}
                </a>
              )
            })
          )}
        </div>
      </Sheet>
    </Dialog.Root>
  )
}

export function TesterHistory({
  send,
  tester,
  game,
  personal,
  children,
}: {
  send: Send
  tester?: string
  game?: string
  personal?: boolean
  children?: ReactNode
}) {
  const [open, show] = useState(false)
  const [filters, set] = useState({ tester, game, page: 0 })
  const [result, save] = useState<{ filters: typeof filters; history?: QAHistory; error?: string }>()
  const history = result?.filters === filters ? result.history : undefined
  const error = result?.filters === filters ? result.error : undefined
  useEffect(() => {
    if (!open) return
    let current = true
    void send({ action: 'history', ...filters }).then((res) => {
      if (current) save({ filters, history: res.history, error: res.error })
    })
    return () => {
      current = false
    }
  }, [send, open, filters])
  const id = history?.tester ?? filters.tester ?? ''
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        show(v)
        if (v) set({ tester, game: game || undefined, page: 0 })
      }}
    >
      <Dialog.Trigger className={children ? 'qt-tester-name' : 'qt-history-link'}>
        {children ?? (personal ? 'My QA history' : 'Tester history')} <History size={16} />
      </Dialog.Trigger>
      <Sheet title={personal ? 'My QA history' : 'Tester history'}>
        <div className="qt-selectors">
          {!personal && (
            <label>
              Tester
              <select
                value={id}
                disabled={!history?.people.length}
                onChange={(e) => set({ ...filters, tester: e.target.value, page: 0 })}
              >
                {!history?.people.length && (
                  <option value="">{history ? 'No active testers' : 'Loading…'}</option>
                )}
                {history?.people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.username}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Experience
            <select
              value={filters.game ?? ''}
              onChange={(e) =>
                set({ tester: id || undefined, game: e.target.value || undefined, page: 0 })
              }
            >
              <option value="">All games</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {error ? (
          <div className="qt-failed" role="alert">
            {error}{' '}
            <button type="button" onClick={() => set({ ...filters })}>
              Retry
            </button>
          </div>
        ) : !history ? (
          <div className="qt-empty" role="status">
            <LoaderCircle size={19} />
            Loading history…
          </div>
        ) : (
          <>
            <div className="qt-totals">
              <div>
                <b>{history.reported}</b> Bugs filed
              </div>
              <div>
                <b>{history.passed}</b> Passed
              </div>
              <div>
                <b>{history.failed}</b> Failed
              </div>
            </div>
            <div className="qt-scroll">
              {history.entries.map((row) => (
                <a
                  href={'#issue=' + row.issue}
                  key={row.event}
                  className="qt-notice"
                  onClick={() => show(false)}
                >
                  <span data-action={row.action}>
                    {row.action === 'report' ? (
                      <MessageSquare size={17} />
                    ) : row.action === 'pass' ? (
                      <CheckCircle2 size={17} />
                    ) : (
                      <X size={17} />
                    )}
                  </span>
                  <div>
                    <p>
                      {row.action === 'report'
                        ? 'Reported a bug'
                        : row.action === 'pass'
                          ? 'Passed a verification'
                          : 'Found a failing fix'}
                    </p>
                    <strong>
                      GB-{row.issue} · {row.title}
                    </strong>
                    {row.note?.includes('\n') && (
                      <p className="qt-note">{row.note.split('\n').slice(1).join('\n')}</p>
                    )}
                    <Dated game={row.game} at={row.at} />
                  </div>
                </a>
              ))}
              {!history.entries.length && (
                <div className="qt-empty">
                  <History size={30} />
                  <strong>No QA activity here yet</strong>
                  <p>Bug reports and verification votes are grouped by tester.</p>
                </div>
              )}
            </div>
            {(history.total > 20 || filters.page > 0) && (
              <div className="qt-bar">
                <span>
                  Page {filters.page + 1} of {Math.ceil(history.total / 20)}
                </span>
                <button
                  type="button"
                  disabled={filters.page === 0}
                  aria-label="Previous history page"
                  onClick={() => set({ ...filters, tester: id, page: filters.page - 1 })}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  disabled={filters.page * 20 + 20 >= history.total}
                  aria-label="Next history page"
                  onClick={() => set({ ...filters, tester: id, page: filters.page + 1 })}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </Sheet>
    </Dialog.Root>
  )
}
