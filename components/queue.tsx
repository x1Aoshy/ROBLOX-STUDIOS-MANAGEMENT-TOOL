'use client'
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { PersonIcon } from './ticket-thread'
import { ticketNeighbors } from '../lib/ticket-view'
import Image from 'next/image'
import { QuickAction, type QuickAccess } from './quick-action'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bug,
  CalendarClock,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Columns3,
  Equal,
  Gamepad2,
  Layers3,
  List,
  MessageSquare,
  Lightbulb,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  ClipboardList,
  UserRound,
  X,
  Inbox,
  SendHorizontal,
  UserRoundCheck,
  PanelLeftOpen,
  ListChecks,
  Keyboard,
} from 'lucide-react'
import {
  games,
  statuses,
  priorities,
  kinds,
  pageSize,
  type Filters,
  type Viewer,
  type Person,
  type Ticket,
  type Stage,
  type TicketList,
  type Send,
} from '@/lib/model'

type Props = {
  viewer: Viewer
  members: Person[]
  send: Send
  create: () => boolean
  open: (id: number) => boolean
  close: () => boolean
  selected?: number
  children: (navigation: ReactNode) => ReactNode
  revision: number
  game: string
  setGame: (id: string) => void
}

const stageIcon = {
  Open: Circle,
  'In progress': CircleDot,
  'Ready for QA': CircleDashed,
  Done: CircleCheck,
}
const priorityIcon = { Critical: ChevronsUp, High: ArrowUp, Medium: Equal, Low: ArrowDown }
const kindIcon = { Bug, Feedback: Lightbulb, Task: ClipboardList }
const orders = { recent: 'Recently updated', oldest: 'Oldest first', priority: 'Highest priority' }
const mineLabels = { reported: 'Reported by me', assigned: 'Assigned to me' }
const count = (n: number) => n.toLocaleString('en-US')
const ticketCount = (n: number) => count(n) + (n === 1 ? ' ticket' : ' tickets')
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })
function updated(stamp: string, now: number) {
  const time = Date.parse(stamp)
  const minutes = Math.floor((now - time) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + 'm ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago'
  return date.format(time)
}

type Snapshot = { key: string; list?: TicketList; error?: string; at: number }
function useIssues(send: Send, filters: Filters, revision: number) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [manual, refresh] = useState(0)
  const [completed, setCompleted] = useState(0)
  const key = JSON.stringify(filters)
  const request = useEffectEvent((filters: Filters) => send({ action: 'list', filters }))
  useEffect(() => {
    let active = true
    let pending = false
    let previous = 0
    async function fetchPage() {
      if (pending || !active) return
      pending = true
      const result = await request(filters).catch(() => ({
        error: 'Could not reach the issue tracker.',
        list: undefined,
      }))
      if (!active) return
      previous = Date.now()
      pending = false
      setCompleted(manual)
      if (result.list) {
        setSnapshot({ key, list: result.list, at: previous })
      } else {
        setSnapshot((old) => ({
          key,
          error: result.error || 'Could not load issues.',
          list: old?.key === key ? old.list : undefined,
          at: old?.at ?? previous,
        }))
      }
    }
    function resume() {
      if (!document.hidden && Date.now() - previous > 3000) void fetchPage()
    }
    void fetchPage()
    const interval = window.setInterval(resume, 45000)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('focus', resume)
    window.addEventListener('online', resume)
    return () => {
      active = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('focus', resume)
      window.removeEventListener('online', resume)
    }
  }, [key, filters, revision, manual])
  return {
    response: snapshot?.key === key ? snapshot : undefined,
    refreshing: manual !== completed,
    refresh: () => refresh((n) => n + 1),
  }
}

const stageLabels: Record<Stage, string> = {
  Open: 'New reports',
  'In progress': 'In progress',
  'Ready for QA': 'Pending test',
  Done: 'Closed / fixed',
}
type Change = (v: Partial<Filters>) => void

function Folders({
  filters,
  refine,
  counts,
  game,
  pick,
  tester,
  back,
  create,
}: {
  filters: Filters
  refine: Change
  counts?: TicketList['counts']
  game: string
  pick: (v: string) => void
  tester: boolean
  back: () => void
  create: Props['create']
}) {
  const total = counts ? statuses.reduce((n, key) => n + counts[key], 0) : undefined
  const personal = [
    ['reported', 'My submissions', SendHorizontal],
    ['assigned', 'Assigned to me', UserRoundCheck],
  ] as const
  return (
    <aside className="qb-folders" aria-label="Ticket queues">
      <div className="qb-folder-title">
        <button
          type="button"
          className="qb-icon qb-folders-back"
          aria-label="Back to list"
          onClick={back}
        >
          <ChevronLeft />
        </button>
        <h1>Bug queues</h1>
        <button
          type="button"
          className="qb-icon"
          title="Feedback"
          aria-label="Feedback queue"
          aria-pressed={filters.kind === 'Feedback'}
          onClick={() =>
            refine({ kind: filters.kind === 'Feedback' ? undefined : 'Feedback', status: undefined })
          }
        >
          <Lightbulb />
        </button>
        <button
          type="button"
          className="qb-icon qb-add"
          title="New ticket (N)"
          aria-label="Create a ticket"
          aria-keyshortcuts="n"
          onClick={create}
        >
          <Plus />
        </button>
      </div>
      <div className="qb-folder-items">
        <div className="qb-group" role="group" aria-label="Status">
          <button
            type="button"
            aria-pressed={!filters.status}
            onClick={() => refine({ status: undefined })}
          >
            <Layers3 />
            <span>All tickets</span>
            <b>{total === undefined ? '–' : count(total)}</b>
          </button>
          {statuses.map((stage) => {
            const Icon = stage === 'Open' ? Inbox : stageIcon[stage]
            return (
              <button
                type="button"
                key={stage}
                data-stage={stage}
                aria-pressed={filters.status === stage}
                onClick={() => refine({ status: stage })}
              >
                <Icon />
                <span>{stageLabels[stage]}</span>
                <b>{counts ? count(counts[stage]) : '–'}</b>
              </button>
            )
          })}
        </div>
        <div className="qb-group qb-personal" role="group" aria-label="Ownership">
          <h2>Personal</h2>
          {personal.map(([key, label, Icon]) =>
            tester && key === 'assigned' ? null : (
              <button
                type="button"
                key={key}
                aria-pressed={filters.mine === key}
                onClick={() => refine({ mine: filters.mine === key ? undefined : key })}
              >
                <Icon />
                <span>{label}</span>
              </button>
            ),
          )}
        </div>
        <div className="qb-group qb-games" role="group" aria-label="Game">
          <h2>Games</h2>
          <button type="button" aria-pressed={!game} onClick={() => pick('')}>
            <Gamepad2 />
            <span>All games</span>
          </button>
          {games.map(({ id, cover, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={game === id}
              title={name}
              onClick={() => pick(id)}
            >
              <Image alt="" src={cover} unoptimized width={32} height={21} />
              <span>{name}</span>
            </button>
          ))}
        </div>
      </div>
      <footer>
        <button type="button" className="qb-compose" onClick={create}>
          <Plus size={16} />
          {tester ? 'Report a bug' : 'New ticket'} <kbd aria-hidden="true">N</kbd>
        </button>
      </footer>
    </aside>
  )
}

function TicketRow({
  item,
  open,
  selected,
  now,
  allGames,
}: {
  item: Ticket
  open: Props['open']
  selected?: number
  now: number
  allGames: boolean
}) {
  const Status = stageIcon[item.status]
  const Type = kindIcon[item.kind]
  const game = games.find((g) => g.id === item.game)
  const due = item.dueDate?.slice(0, 10)
  return (
    <button
      type="button"
      id={'queue-ticket-' + item.id}
      className="qb-row"
      onClick={() => open(item.id)}
      aria-current={selected === item.id ? 'true' : undefined}
      data-stage={item.status}
    >
      <span className="qb-photo">
        <PersonIcon person={item.reporter} />
        <span
          className="qb-row-dot"
          role="img"
          data-priority={item.priority}
          aria-label={item.priority + ' priority'}
          title={item.priority + ' priority'}
        />
      </span>
      <span className="qb-row-text">
        <span className="qb-row-top">
          <span className="qb-reporter">{item.reporter.username}</span>
          <time title={fullTime.format(new Date(item.updatedAt))} dateTime={item.updatedAt}>
            {updated(item.updatedAt, now)}
          </time>
        </span>
        <strong className="qb-subject">{item.title}</strong>
        <span className="qb-row-meta">
          <span className="qb-state">
            <Status size={12} />
            {item.status}
          </span>
          <span className="qb-id" title={item.kind}>
            <Type size={12} />#{item.id}
          </span>
          {item.priority === 'Critical' && (
            <span className="qb-critical" aria-hidden="true">
              <ChevronsUp size={13} />
              Critical
            </span>
          )}
          {item.comments > 0 && (
            <span aria-label={item.comments + (item.comments === 1 ? ' comment' : ' comments')}>
              <MessageSquare size={12} />
              {item.comments}
            </span>
          )}
        </span>
        {(allGames || due || item.status === 'Ready for QA') && (
          <span className="qb-row-game">
            {allGames && <span>{game?.name}</span>}
            {item.status === 'Ready for QA' && (item.yes > 0 || item.no > 0) && (
              <span>
                {item.yes} pass · {item.no} fail
              </span>
            )}
            {due && item.status !== 'Done' && (
              <time data-late={due < new Date(now).toISOString().slice(0, 10)} dateTime={due}>
                Due {date.format(Date.parse(due))}
              </time>
            )}
          </span>
        )}
      </span>
    </button>
  )
}
function EmptyPane({
  create,
  first,
  open,
  filtered,
  clear,
  loading,
}: {
  create: Props['create']
  first?: number
  open: Props['open']
  filtered: boolean
  clear: () => void
  loading: boolean
}) {
  return (
    <div className="qb-idle">
      <div className="qb-idle-copy">
        <svg viewBox="0 0 150 104" fill="none" className="qb-envelope" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 35h-8m13-8-6-7m94-9 4-7m6 15 8-2" opacity=".42" />
            <g transform="rotate(9 77 52)">
              <rect x="35" y="23" width="88" height="63" rx="6" fill="var(--tint)" />
            </g>
            <g transform="rotate(-7 69 57)">
              <rect x="24" y="23" width="88" height="63" rx="7" fill="var(--card)" />
              <path d="M25 42h85" opacity=".4" />
              <path d="M34 33h1m6 0h1m6 0h1" strokeWidth="3.4" />
              <path d="M75 57h24m-24 8h17m-17 8h12" opacity=".42" />
              <g transform="translate(41,52)">
                <path d="M5 8 0 4m5 11H0m6 6-4 4M23 8l5-4m-5 11h5m-6 6 4 4M10 4 8 0m10 4 2-4" />
                <rect x="5" y="4" width="18" height="21" rx="9" fill="var(--tint)" />
                <path d="M5 12h18m-9 1v12" />
              </g>
            </g>
            <path
              d="M133 56c0 6-4 11-10 11 6 0 10 4 10 11 0-7 4-11 10-11-6 0-10-5-10-11Z"
              fill="var(--accent)"
              stroke="var(--accent)"
            />
          </g>
        </svg>
        <h2>
          {loading
            ? 'Opening the queue…'
            : first
              ? 'No ticket selected'
              : filtered
                ? 'No matching tickets'
                : 'You’re all caught up'}
        </h2>
        <p>
          {loading
            ? 'Checking for updates.'
            : first
              ? 'Select a ticket to review the report, see screenshots and reply.'
              : filtered
                ? 'Try a different game or clear your filters to see the rest of the queue.'
                : 'New reports and feedback will appear here.'}
        </p>
        {!loading &&
          (first ? (
            <button type="button" onClick={() => open(first)}>
              Open first ticket <ChevronRight size={15} />
            </button>
          ) : filtered ? (
            <button type="button" onClick={clear}>
              Clear filters
            </button>
          ) : (
            <button type="button" onClick={create}>
              <Plus size={16} />
              Create first ticket
            </button>
          ))}
      </div>
      <div className="qb-keys" aria-label="Keyboard shortcuts">
        <Keyboard size={16} />
        <span>
          <kbd>J</kbd>
          <kbd>K</kbd> Browse
        </span>
        <span>
          <kbd>/</kbd> Search
        </span>
        <span>
          <kbd>N</kbd> New
        </span>
      </div>
    </div>
  )
}
function Issue({ item, open, now }: { item: Ticket; open: Props['open']; now: number }) {
  const game = games.find((g) => g.id === item.game)
  const Type = kindIcon[item.kind]
  const Status = stageIcon[item.status]
  const Priority = priorityIcon[item.priority]
  const due = item.dueDate?.slice(0, 10)
  const assigned = item.assignee?.username
  return (
    <button
      id={'queue-ticket-' + item.id}
      className="qq-issue"
      type="button"
      onClick={() => open(item.id)}
    >
      <span className="qq-main">
        <span className="qq-meta">
          <span data-kind={item.kind}>
            <Type size={14} />
            {item.kind}
          </span>
          <span className="qq-key">#GB-{item.id}</span>
          {item.comments > 0 && (
            <span aria-label={count(item.comments) + ' comments'}>
              <MessageSquare size={13} />
              {count(item.comments)}
            </span>
          )}
          {item.status === 'Ready for QA' && (item.yes > 0 || item.no > 0) && (
            <span title="QA votes" aria-label={item.yes + ' pass, ' + item.no + ' fail'}>
              <CheckCheck size={14} />
              {item.yes} pass · {item.no} fail
            </span>
          )}
        </span>
        <strong>{item.title}</strong>
        <span className="qq-byline">
          {game && <Image width={34} height={20} src={game.cover} alt="" />}
          <span>{game?.name ?? item.game}</span>
          <span>·</span>
          <span>by {item.reporter.username}</span>
        </span>
      </span>
      <span className="qq-status" data-stage={item.status}>
        <Status size={14} />
        {item.status}
      </span>
      <span className="qq-priority" data-priority={item.priority}>
        <Priority size={16} />
        {item.priority}
      </span>
      <span className="qq-owner" title={assigned ? 'Assigned to ' + assigned : 'Unassigned'}>
        {assigned ? (
          <span aria-hidden="true">{assigned.slice(0, 2).toUpperCase()}</span>
        ) : (
          <UserRound size={15} />
        )}
        <span>{assigned ?? 'Unassigned'}</span>
      </span>
      <span className="qq-time">
        <time dateTime={item.updatedAt} title={fullTime.format(new Date(item.updatedAt))}>
          {updated(item.updatedAt, now)}
        </time>
        {due && item.status !== 'Done' && (
          <time
            dateTime={due}
            data-late={due < new Date(now).toISOString().slice(0, 10)}
            title={'Due ' + due}
          >
            <CalendarClock size={13} />
            Due {date.format(Date.parse(due))}
          </time>
        )}
      </span>
      <ChevronRight size={16} className="qq-arrow" />
    </button>
  )
}

function Columns({
  access,
  list,
  status,
  open,
  now,
}: {
  list: TicketList
  access: QuickAccess
  status?: Stage
  open: Props['open']
  now: number
}) {
  return (
    <div className="qq-board" data-single={!!status}>
      {statuses
        .filter((s) => !status || s === status)
        .map((s) => {
          const items = list.items.filter((t) => t.status === s)
          const Icon = stageIcon[s]
          return (
            <section key={s}>
              <h2 data-stage={s}>
                <Icon size={16} />
                {s} <span>{count(items.length)}</span>
              </h2>
              <div>
                {items.map((item) => (
                  <QuickAction key={item.id} item={item} access={access}>
                    <Issue item={item} open={open} now={now} />
                  </QuickAction>
                ))}
                {!items.length && <p>{list.counts[s] ? 'None on this page' : 'No issues'}</p>}
              </div>
            </section>
          )
        })}
    </div>
  )
}

export function Queue({
  viewer,
  members,
  send,
  create,
  open,
  close,
  children,
  selected,
  revision,
  game,
  setGame,
}: Props) {
  const [filters, setFilters] = useState<Filters>({ page: 0 })
  const [search, setSearch] = useState('')
  const [expanded, expand] = useState(false)
  const [folders, setFolders] = useState(false)
  const [boardMode, setBoard] = useState(false)
  const board = boardMode && !selected
  const results = useRef<HTMLDivElement>(null)
  const lastScroll = useRef(0)
  const lastJump = useRef<number>(undefined)
  useLayoutEffect(() => {
    if (!selected && !board && !folders && results.current) {
      results.current.scrollTop = lastScroll.current
      if (lastJump.current !== undefined) {
        document
          .getElementById('queue-ticket-' + lastJump.current)
          ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        lastJump.current = undefined
      }
    }
  }, [selected, board, folders])
  function resetPosition() {
    lastScroll.current = 0
    results.current?.scrollTo(0, 0)
  }
  const input = useRef<HTMLInputElement>(null)
  const filterTrigger = useRef<HTMLButtonElement>(null)
  const folderTrigger = useRef<HTMLButtonElement>(null)
  const sidebar = useRef<HTMLDivElement>(null)
  const active = useMemo(() => ({ ...filters, game: game || undefined }), [filters, game])
  const { response, refresh, refreshing } = useIssues(send, active, revision)
  const access = { send, viewer, members, refresh }
  const list = response?.list
  const { previous, next } = ticketNeighbors(list?.items ?? [], selected)
  const pages = list ? Math.max(1, Math.ceil(list.total / pageSize)) : 0
  const currentGame = games.find((g) => g.id === game)
  const extra = [filters.mine, filters.kind, filters.priority].filter(Boolean).length
  const filtered = !!(extra || filters.status || filters.q)
  const tester = viewer.role === 'Tester'
  const searching = search.trim() !== (filters.q ?? '')
  const label = filters.status ? stageLabels[filters.status] : 'All tickets'
  useEffect(() => {
    if (!searching) return
    const timer = window.setTimeout(() => {
      setFilters((old) => ({ ...old, q: search.trim() || undefined, page: 0 }))
      resetPosition()
    }, 260)
    return () => clearTimeout(timer)
  }, [search, searching])
  function refine(next: Partial<Filters>) {
    setFilters((old) => ({ ...old, page: 0, ...next }))
    resetPosition()
  }
  function leaveFolders() {
    setFolders(false)
    requestAnimationFrame(() => folderTrigger.current?.focus({ preventScroll: true }))
  }
  function changeFolder(next: Partial<Filters>, nextGame?: string) {
    if (selected && !close()) return
    if (nextGame !== undefined) setGame(nextGame)
    refine(next)
    if (folders) leaveFolders()
  }
  function clear(all = false) {
    if (all && selected && !close()) return
    if (all) setGame('')
    setSearch('')
    setFilters({ order: filters.order, page: 0 })
    resetPosition()
  }
  function changeLayout() {
    if (selected && !close()) return
    setBoard(!board)
    setFolders(false)
    expand(false)
  }
  function jump(id: number) {
    if (!open(id)) return
    lastJump.current = id
    requestAnimationFrame(() =>
      document
        .getElementById('queue-ticket-' + id)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    )
  }
  const shortcuts = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      event.isComposing ||
      document.querySelector('[role="dialog"],dialog[open],.app-account details[open]') ||
      (target instanceof HTMLElement && target.closest('input,textarea,select,[contenteditable=true]'))
    )
      return
    const key = event.key.toLowerCase()
    if (key === 'escape') {
      if (expanded) {
        expand(false)
        filterTrigger.current?.focus()
      } else if (folders) leaveFolders()
      else if (selected) close()
      return
    }
    if (key === '/') {
      event.preventDefault()
      if (selected && window.matchMedia('(max-width:760px)').matches && !close()) return
      setFolders(false)
      requestAnimationFrame(() => {
        input.current?.focus()
        input.current?.select()
      })
      return
    }
    if (key === 'n' && !event.repeat) {
      event.preventDefault()
      create()
      return
    }
    if ((key !== 'j' && key !== 'k') || !list?.items.length || folders) return
    event.preventDefault()
    const index = list.items.findIndex((t) => t.id === selected)
    const next =
      index < 0
        ? key === 'j'
          ? 0
          : list.items.length - 1
        : Math.max(0, Math.min(list.items.length - 1, index + (key === 'j' ? 1 : -1)))
    jump(list.items[next].id)
  })
  useEffect(() => {
    const check = (event: KeyboardEvent) => shortcuts(event)
    window.addEventListener('keydown', check)
    return () => window.removeEventListener('keydown', check)
  }, [])
  const activeFilters = extra > 0 && !expanded
  function paginate(page: number) {
    refine({ page })
    results.current?.focus({ preventScroll: true })
  }
  const toolButton = (
    <button
      type="button"
      className="qb-icon"
      aria-label={board ? 'List view' : 'Board view'}
      title={board ? 'List view' : 'Board view'}
      onClick={changeLayout}
    >
      {board ? <List /> : <Columns3 />}
    </button>
  )
  return (
    <section
      className="qb-desk"
      aria-label="Issue tracker"
      data-board={board || undefined}
      data-view={folders ? 'folders' : selected ? 'detail' : 'list'}
    >
      <div className="qb-aside" ref={sidebar}>
        <Folders
          filters={filters}
          refine={(v) => changeFolder(v)}
          counts={list?.counts}
          game={game}
          pick={(id) => changeFolder({}, id)}
          tester={tester}
          create={() => {
            setFolders(false)
            return create()
          }}
          back={leaveFolders}
        />
      </div>
      <section className="qb-inbox" aria-label="Ticket list">
        <div className="qb-top">
          <button
            className="qb-icon qb-open-folders"
            ref={folderTrigger}
            aria-label="Open queues"
            title="Open queues"
            onClick={() => {
              if (selected && !close()) return
              setFolders(true)
              requestAnimationFrame(() =>
                sidebar.current?.querySelector<HTMLButtonElement>('.qb-folders-back')?.focus(),
              )
            }}
          >
            <PanelLeftOpen />
          </button>
          <div className="qb-search">
            <Search size={16} aria-hidden />
            <input
              ref={input}
              type="search"
              value={search}
              maxLength={100}
              autoComplete="off"
              aria-label="Search tickets"
              placeholder="Search tickets…"
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearch('')
                  input.current?.blur()
                }
              }}
            />
            {!search && <kbd>/</kbd>}
          </div>
          <button
            type="button"
            className="qb-icon"
            aria-label="Filters and sorting"
            aria-expanded={expanded}
            aria-controls="qb-filters"
            ref={filterTrigger}
            title="Filters and sorting"
            onClick={() => expand(!expanded)}
          >
            <SlidersHorizontal />
            {extra > 0 && <i />}
          </button>
          {toolButton}
          <button
            type="button"
            className="qb-icon qb-compact-create"
            aria-label="New ticket"
            title="New ticket"
            onClick={create}
          >
            <Plus />
          </button>
        </div>
        <div className="qb-list-title">
          <div className="qb-label">
            <h2>{label}</h2>
            <span aria-label={list ? ticketCount(list.total) : 'Loading count'}>
              {list ? count(list.total) : '–'}
            </span>
          </div>
          <div className="qb-stages" role="group" aria-label="Filter by status">
            {([undefined, ...statuses] as const).map((status) => (
              <button
                type="button"
                key={status ?? 'all'}
                onClick={() => refine({ status })}
                aria-pressed={filters.status === status}
                aria-label={status ?? 'All tickets'}
              >
                {status === 'Ready for QA' ? 'QA' : (status ?? 'All')}
                {!status && !filters.status && list && <span>{count(list.total)}</span>}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="qb-icon qb-refresh"
            title="Refresh tickets"
            aria-label="Refresh tickets"
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw size={14} />
          </button>
        </div>
        <div className="qb-filters" id="qb-filters" hidden={!expanded}>
          <label>
            Type
            <select
              value={filters.kind ?? ''}
              onChange={(e) => refine({ kind: (e.target.value || undefined) as Filters['kind'] })}
            >
              <option value="">All types</option>
              {kinds
                .filter((k) => !tester || k !== 'Task')
                .map((k) => (
                  <option key={k}>{k}</option>
                ))}
            </select>
          </label>
          <label>
            Priority
            <select
              value={filters.priority ?? ''}
              onChange={(e) =>
                refine({ priority: (e.target.value || undefined) as Filters['priority'] })
              }
            >
              <option value="">All priorities</option>
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Ownership
            <select
              value={filters.mine ?? ''}
              onChange={(e) => refine({ mine: (e.target.value || undefined) as Filters['mine'] })}
            >
              <option value="">Everyone</option>
              {!tester && <option value="assigned">Assigned to me</option>}
              <option value="reported">Reported by me</option>
            </select>
          </label>
          <label>
            Sort by
            <select
              value={filters.order ?? 'recent'}
              onChange={(e) => refine({ order: e.target.value as Filters['order'] })}
            >
              {Object.entries(orders).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={!filtered && !search} onClick={() => clear()}>
            Clear filters
          </button>
          <button
            type="button"
            onClick={() => {
              expand(false)
              filterTrigger.current?.focus()
            }}
          >
            Done
          </button>
        </div>
        {(activeFilters || currentGame || filters.status) && (
          <div className="qb-chips">
            {currentGame && (
              <button
                className="qb-mobile-game"
                aria-label={'Remove game filter ' + currentGame.name}
                onClick={() => changeFolder({}, '')}
              >
                <span>{currentGame.name}</span>
                <X size={11} />
              </button>
            )}
            {filters.status && (
              <button
                className="qb-mobile-game qb-status-clear"
                aria-label="Clear status"
                onClick={() => refine({ status: undefined })}
              >
                {label}
                <X size={11} />
              </button>
            )}
            {activeFilters &&
              (['mine', 'kind', 'priority'] as const).map((key) =>
                filters[key] ? (
                  <button key={key} onClick={() => refine({ [key]: undefined })}>
                    {key === 'mine' && filters.mine ? mineLabels[filters.mine] : filters[key]}{' '}
                    <X size={11} />
                  </button>
                ) : null,
              )}
          </div>
        )}
        <span className="qb-sr" role="status">
          {searching || !response
            ? 'Loading tickets…'
            : list
              ? ticketCount(list.total) + ', page ' + (filters.page + 1) + ' of ' + pages
              : ''}
        </span>
        {response?.error && (
          <div className="qb-error" role="alert">
            <AlertCircle size={16} />
            <span>
              {response.error} {list && 'Showing the last saved list.'}
            </span>
            <button onClick={refresh}>Retry</button>
          </div>
        )}
        <div
          className="qb-results"
          ref={results}
          onScroll={(e) => {
            if (!board && !folders && e.currentTarget.clientHeight)
              lastScroll.current = e.currentTarget.scrollTop
          }}
          tabIndex={-1}
          aria-busy={searching || !response || refreshing}
        >
          {!response ? (
            <div className="qb-loading" aria-hidden>
              {[0, 1, 2, 3].map((n) => (
                <div key={n} />
              ))}
            </div>
          ) : list?.items.length ? (
            board ? (
              <Columns {...{ list, open, access, now: response.at, status: filters.status }} />
            ) : (
              <div className="qb-rows">
                {list.items.map((item) => (
                  <QuickAction key={item.id} access={access} item={item} active={selected === item.id}>
                    <TicketRow {...{ item, open, selected, now: response.at, allGames: !game }} />
                  </QuickAction>
                ))}
              </div>
            )
          ) : (
            list && (
              <div className="qb-clear">
                <div>{filtered ? <Search size={18} /> : <ListChecks size={20} />}</div>
                <h3>
                  {filters.page ? 'Last page reached' : filtered ? 'No matches' : 'Queue is clear'}
                </h3>
                <p>
                  {filters.page
                    ? 'The queue has changed.'
                    : filtered
                      ? 'Try another search or filter.'
                      : currentGame
                        ? 'No tickets for this game yet.'
                        : 'No tickets in this queue right now.'}
                </p>
                {filters.page ? (
                  <button onClick={() => paginate(0)}>First page</button>
                ) : filtered || currentGame ? (
                  <button onClick={() => clear(true)}>Clear filters</button>
                ) : (
                  <button onClick={create}>Start a ticket</button>
                )}
              </div>
            )
          )}
        </div>
        {list && (pages > 1 || filters.page > 0) && (
          <footer className="qb-pagination">
            <button
              className="qb-icon"
              disabled={filters.page === 0}
              aria-label="Previous page"
              onClick={() => paginate(filters.page - 1)}
            >
              <ChevronLeft />
            </button>
            <span>
              Page {filters.page + 1} of {pages}
            </span>
            <button
              className="qb-icon"
              disabled={filters.page + 1 >= pages}
              aria-label="Next page"
              onClick={() => paginate(filters.page + 1)}
            >
              <ChevronRight />
            </button>
          </footer>
        )}
      </section>
      {!board && (
        <div className="qb-detail">
          {selected ? (
            children(
              previous === undefined && next === undefined ? null : (
                <>
                  <button
                    type="button"
                    className="qi-icon"
                    aria-label="Previous ticket"
                    disabled={previous === undefined}
                    aria-keyshortcuts="K"
                    title="Previous ticket (K)"
                    onClick={() => previous !== undefined && jump(previous)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    type="button"
                    className="qi-icon"
                    aria-label="Next ticket"
                    disabled={next === undefined}
                    aria-keyshortcuts="J"
                    title="Next ticket (J)"
                    onClick={() => next !== undefined && jump(next)}
                  >
                    <ChevronRight />
                  </button>
                </>
              ),
            )
          ) : response?.error && !list ? (
            <div className="qb-idle">
              <div className="qb-idle-copy">
                <AlertCircle />
                <h2>Can’t load tickets</h2>
                <p>{response.error}</p>
                <button onClick={refresh}>Retry</button>
              </div>
            </div>
          ) : (
            <EmptyPane
              create={create}
              first={list?.items[0]?.id}
              open={open}
              loading={!response}
              filtered={filtered || !!game}
              clear={() => clear(true)}
            />
          )}
        </div>
      )}
    </section>
  )
}
