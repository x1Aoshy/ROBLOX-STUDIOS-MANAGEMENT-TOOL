import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bug,
  CalendarClock,
  CheckCheck,
  ChevronDown,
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
} from 'lucide-react'
import {
  games,
  statuses,
  priorities,
  kinds,
  pageSize,
  type Filters,
  type Viewer,
  type Ticket,
  type Stage,
  type TicketList,
  type Send,
} from '@/lib/model'

type Props = {
  viewer: Viewer
  send: Send
  create: () => void
  open: (id: number) => void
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

function GameChooser({ game, choose }: { game: string; choose: (id: string) => void }) {
  const selected = games.find((g) => g.id === game)
  return (
    <div className="qq-games" role="group" aria-label="Game">
      <button type="button" aria-pressed={!game} onClick={() => choose('')}>
        <Gamepad2 size={21} />
        All games
      </button>
      {games.map((g) => (
        <button type="button" key={g.id} aria-pressed={game === g.id} onClick={() => choose(g.id)}>
          <Image src={g.cover} alt="" width={68} height={39} />
          <span>{g.name}</span>
        </button>
      ))}
      <label className="qq-game-select">
        {selected ? (
          <Image src={selected.cover} width={60} height={34} alt="" />
        ) : (
          <Gamepad2 size={21} />
        )}
        <select aria-label="Game" value={game} onChange={(event) => choose(event.target.value)}>
          <option value="">All games</option>
          {games.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <ChevronDown size={16} />
      </label>
    </div>
  )
}

function Stages({
  selected,
  choose,
  counts,
}: {
  selected?: Stage
  choose: (status?: Stage) => void
  counts?: TicketList['counts']
}) {
  const total = counts ? count(statuses.reduce((sum, s) => sum + counts[s], 0)) : '–'
  const Current = selected ? stageIcon[selected] : Layers3
  return (
    <div className="qq-stages" role="group" aria-label="Status">
      <button type="button" aria-pressed={!selected} onClick={() => choose()}>
        All <span>{total}</span>
      </button>
      {statuses.map((stage) => {
        const Icon = stageIcon[stage]
        return (
          <button
            type="button"
            key={stage}
            aria-pressed={selected === stage}
            data-stage={stage}
            onClick={() => choose(stage)}
          >
            <Icon size={15} />
            {stage} <span>{counts ? count(counts[stage]) : '–'}</span>
          </button>
        )
      })}
      <label className="qq-stage-select" data-stage={selected}>
        <Current size={16} />
        <select
          aria-label="Status"
          value={selected ?? ''}
          onChange={(event) => choose((event.target.value || undefined) as Stage | undefined)}
        >
          <option value="">All statuses ({total})</option>
          {statuses.map((stage) => (
            <option key={stage} value={stage}>
              {stage} ({counts ? count(counts[stage]) : '–'})
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </label>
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
    <button className="qq-issue" type="button" onClick={() => open(item.id)}>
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

function Results({
  list,
  open,
  now,
  board,
  status,
}: {
  list: TicketList
  open: Props['open']
  now: number
  board: boolean
  status?: Stage
}) {
  if (!board)
    return (
      <div className="qq-list">
        <div className="qq-head" aria-hidden="true">
          <span>Issue</span>
          <span>Status</span>
          <span>Priority</span>
          <span>Assignee</span>
          <span>Updated</span>
        </div>
        {list.items.map((item) => (
          <Issue key={item.id} item={item} open={open} now={now} />
        ))}
      </div>
    )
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
                  <Issue key={item.id} item={item} open={open} now={now} />
                ))}
                {!items.length && <p>{list.counts[s] ? 'None on this page' : 'No issues'}</p>}
              </div>
            </section>
          )
        })}
    </div>
  )
}

function Blank({
  filtered,
  reset,
  game,
  create,
  viewer,
}: {
  filtered: boolean
  reset: () => void
  game: string
  create: Props['create']
  viewer: Viewer
}) {
  const title = games.find((g) => g.id === game)?.name
  return (
    <div className="qq-empty">
      <svg
        viewBox="0 0 158 112"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <ellipse cx="80" cy="98" rx="57" ry="6" fill="currentColor" opacity=".08" stroke="none" />
        <path d="M29 54 45 29h69l15 25v29a9 9 0 0 1-9 9H38a9 9 0 0 1-9-9Z" fill="var(--tint)" />
        <g transform="rotate(-9 80 48)">
          <rect x="48" y="13" width="62" height="70" rx="5" fill="var(--card)" />
          <path d="m57 27 3 3 5-6m-8 16 3 3 5-6" stroke="var(--accent)" strokeWidth="3" />
          <path d="M72 27h26M72 40h19" opacity=".5" />
        </g>
        <path d="M29 54h30l6 11h28l6-11h30v29a9 9 0 0 1-9 9H38a9 9 0 0 1-9-9Z" fill="var(--card)" />
        <path d="M71 77h16" stroke="var(--accent)" strokeWidth="4" />
        <path d="m24 16 6 6m-16 7 9 1m102-14 3-8m4 16 10-4" stroke="var(--accent)" strokeWidth="3" />
        {filtered && (
          <g transform="translate(111 63)">
            <path d="m10 10 18 18" strokeWidth="8" />
            <circle r="17" fill="var(--card)" />
            <path d="M-9 0a9 9 0 0 1 9-9" stroke="var(--accent)" />
          </g>
        )}
      </svg>
      <h2>{filtered ? 'No matching issues' : 'No issues yet'}</h2>
      <p>
        {filtered
          ? 'Try another search or clear your filters.'
          : (viewer.role === 'Tester'
              ? 'Report a bug or share feedback'
              : 'Report a bug, share feedback or create a task') +
            (title ? ' for ' + title : '') +
            '.'}
      </p>
      <button type="button" onClick={filtered ? reset : create}>
        {filtered ? (
          <>
            <X size={16} />
            Clear filters
          </>
        ) : (
          <>
            <Plus size={16} />
            New issue
          </>
        )}
      </button>
    </div>
  )
}

export function Queue({ viewer, send, create, open, revision, game, setGame }: Props) {
  const [filters, setFilters] = useState<Filters>({ page: 0 })
  const [search, setSearch] = useState('')
  const [expanded, expand] = useState(false)
  const [board, setBoard] = useState(false)
  const results = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const active = useMemo(() => ({ ...filters, game: game || undefined }), [filters, game])
  const { response, refresh, refreshing } = useIssues(send, active, revision)
  const list = response?.list
  const error = response?.error
  const pages = list ? Math.max(1, Math.ceil(list.total / pageSize)) : 0
  const total = list?.total ?? 0
  const extra = [filters.mine, filters.kind, filters.priority].filter(Boolean).length
  const filtered = !!(extra || filters.status || filters.q)
  const tester = viewer.role === 'Tester'
  const page = filters.page
  const searching = search.trim() !== (filters.q ?? '')
  useEffect(() => {
    if (!searching) return
    const timer = window.setTimeout(() => {
      setFilters((old) => ({ ...old, q: search.trim() || undefined, page: 0 }))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search, searching])
  function refine(next: Partial<Filters>) {
    setFilters((old) => ({ ...old, page: 0, ...next }))
  }
  function clear() {
    setSearch('')
    setFilters({ order: filters.order, page: 0 })
  }
  function go(page: number) {
    refine({ page })
    results.current?.focus({ preventScroll: true })
    results.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <section className="qa-queue" aria-label="Issue tracker">
      <div className="qq-title">
        <h1>Issues</h1>
        <button className="qq-create" type="button" onClick={create}>
          <Plus size={19} />
          New issue
        </button>
      </div>
      <GameChooser
        game={game}
        choose={(id) => {
          if (id === game) return
          setGame(id)
          refine({})
        }}
      />
      <div className="qq-panel" tabIndex={-1} ref={results}>
        <div className="qq-navigation">
          <Stages
            selected={filters.status}
            choose={(status) => refine({ status })}
            counts={list?.counts}
          />
          <div className="qq-mode" role="group" aria-label="Issue layout">
            <button
              type="button"
              aria-pressed={!board}
              aria-label="List"
              title="List"
              onClick={() => setBoard(false)}
            >
              <List size={16} />
              <span>List</span>
            </button>
            <button
              type="button"
              aria-pressed={board}
              aria-label="Board"
              title="Board"
              onClick={() => setBoard(true)}
            >
              <Columns3 size={16} />
              <span>Board</span>
            </button>
          </div>
        </div>
        <div className="qq-tools">
          <div className="qq-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Search issues"
              ref={input}
              placeholder="Search issues or #GB-123"
              maxLength={100}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && searching) refine({ q: search.trim() || undefined })
              }}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearch('')
                  refine({ q: undefined })
                  input.current?.focus()
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            className="qq-toggle"
            type="button"
            aria-expanded={expanded}
            aria-controls="qq-filters"
            onClick={() => expand(!expanded)}
          >
            <SlidersHorizontal size={16} />
            Filters{extra > 0 && <span>{extra}</span>}
            <ChevronDown size={14} />
          </button>
          <label className="qq-sort">
            <ArrowUpDown size={15} />
            <select
              aria-label="Sort issues"
              value={filters.order ?? 'recent'}
              onChange={(event) => refine({ order: event.target.value as Filters['order'] })}
            >
              {Object.entries(orders).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown size={14} />
          </label>
          <button
            className="qq-refresh"
            aria-label="Refresh issues"
            type="button"
            title="Refresh issues"
            onClick={refresh}
            disabled={refreshing || !response}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <div className="qq-filters" id="qq-filters" hidden={!expanded}>
          <label>
            <span>Ownership</span>
            <select
              value={filters.mine ?? ''}
              onChange={(event) =>
                refine({ mine: (event.target.value || undefined) as Filters['mine'] })
              }
            >
              <option value="">Everyone</option>
              {!tester && <option value="assigned">Assigned to me</option>}
              <option value="reported">Reported by me</option>
            </select>
          </label>
          <label>
            <span>Issue type</span>
            <select
              value={filters.kind ?? ''}
              onChange={(event) =>
                refine({ kind: (event.target.value || undefined) as Filters['kind'] })
              }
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
            <span>Priority</span>
            <select
              value={filters.priority ?? ''}
              onChange={(event) =>
                refine({ priority: (event.target.value || undefined) as Filters['priority'] })
              }
            >
              <option value="">All priorities</option>
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <button type="button" disabled={!filtered && !search} onClick={clear}>
            Clear filters
          </button>
        </div>
        {extra > 0 && !expanded && (
          <div className="qq-applied">
            {(['mine', 'kind', 'priority'] as const).map((key) => {
              const label = key === 'mine' && filters.mine ? mineLabels[filters.mine] : filters[key]
              return label ? (
                <button
                  type="button"
                  key={key}
                  aria-label={'Remove ' + label + ' filter'}
                  onClick={() => refine({ [key]: undefined })}
                >
                  {label}
                  <X size={13} />
                </button>
              ) : null
            })}
            <button type="button" onClick={clear}>
              Clear filters
            </button>
          </div>
        )}
        <span className="qq-assist" role="status">
          {searching || !response || refreshing
            ? 'Loading issues'
            : list
              ? count(total) +
                (total === 1 ? ' issue' : ' issues') +
                ', page ' +
                count(page + 1) +
                ' of ' +
                count(pages)
              : ''}
        </span>
        {error && (
          <div className="qq-error" role="alert">
            <AlertCircle size={18} />
            <span>
              {error}
              {list && ' Showing the last available results.'}
            </span>
            <button type="button" onClick={refresh} disabled={refreshing}>
              Retry
            </button>
          </div>
        )}
        <div aria-busy={!response || refreshing || searching} className="qq-results">
          {!response ? (
            <div className="qq-loading" aria-hidden="true">
              <RefreshCw size={19} />
              Loading issues…
            </div>
          ) : list && list.items.length ? (
            <>
              {board && pages > 1 && (
                <p className="qq-page-note">
                  Board shows issues {count(page * pageSize + 1)}–
                  {count(page * pageSize + list.items.length)} of {count(total)}.
                </p>
              )}
              <Results list={list} board={board} status={filters.status} now={response.at} open={open} />
            </>
          ) : list && page > 0 ? (
            <div className="qq-empty">
              <h2>No more issues on this page</h2>
              <button type="button" onClick={() => go(0)}>
                <ChevronLeft size={16} />
                Back to first page
              </button>
            </div>
          ) : (
            list && (
              <Blank filtered={filtered} reset={clear} create={create} game={game} viewer={viewer} />
            )
          )}
        </div>
        {list && list.items.length > 0 && (
          <div className="qq-footer">
            <span>
              {pages > 1 &&
                count(page * pageSize + 1) + '–' + count(page * pageSize + list.items.length) + ' of '}
              {count(total)} {total === 1 ? 'issue' : 'issues'}
            </span>
            {pages > 1 && (
              <nav aria-label="Issue pages">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={!page}
                  onClick={() => go(page - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                <span>
                  {count(page + 1)} / {count(pages)}
                </span>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={page + 1 >= pages}
                  onClick={() => go(page + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </nav>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
