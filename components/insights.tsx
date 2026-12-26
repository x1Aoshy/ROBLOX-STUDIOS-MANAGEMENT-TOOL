'use client'

import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  ChartNoAxesColumn,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Gamepad2,
  Layers,
  LoaderCircle,
  RefreshCw,
  UserRoundMinus,
  UsersRound,
} from 'lucide-react'
import { games, statuses, type IssueInsights, type Send } from '../lib/model'

type Props = { send: Send; game: string; setGame: (game: string) => void; open: (id: number) => void }
type Day = IssueInsights['trend'][number]
const fields = ['bugs', 'feedback', 'tasks'] as const
const labels = { bugs: 'Bugs', feedback: 'Feedback', tasks: 'Tasks' }
const num = (n: number) => n.toLocaleString('en-US')
const sum = (d: Omit<Day, 'day'>) => d.bugs + d.feedback + d.tasks
const utc = (iso: string) => new Date(iso).toISOString().slice(0, 10)
function date(value: string, year = false) {
  return new Date(value).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: year ? 'numeric' : undefined,
  })
}
function Overview({ data }: { data: IssueInsights }) {
  const counts = [
    ['Active tickets', data.active, Layers],
    ['Unassigned', data.unassigned, UserRoundMinus],
    ['Overdue', data.overdue, CalendarClock],
    ['Critical', data.critical, CircleAlert],
  ] as const
  return (
    <dl className="ix-metrics">
      {counts.map(([name, value, Icon], index) => (
        <div key={name} data-urgent={index >= 2 && value > 0}>
          <dt>
            <Icon size={17} aria-hidden />
            {name}
          </dt>
          <dd>{num(value)}</dd>
        </div>
      ))}
    </dl>
  )
}

function Trend({ days }: { days: Day[] }) {
  const [selection, select] = useState<string>()
  const rows = [...days].sort((a, b) => a.day.localeCompare(b.day))
  const picked = rows.find((row) => row.day === selection)
  const totals = rows.reduce(
    (acc, d) => ({
      bugs: acc.bugs + d.bugs,
      tasks: acc.tasks + d.tasks,
      feedback: acc.feedback + d.feedback,
    }),
    { bugs: 0, feedback: 0, tasks: 0 },
  )
  const max = Math.max(...rows.map(sum), 1)
  return (
    <section className="ix-card ix-trend">
      <div className="ix-heading">
        <h2>New tickets</h2>
        <span>Last 14 days · UTC</span>
      </div>
      {!sum(totals) ? (
        <div className="ix-quiet">
          <ChartNoAxesColumn aria-hidden />
          No new tickets in the last 14 days.
        </div>
      ) : (
        <>
          <div
            className="ix-chart"
            role="group"
            aria-label="Tickets created each day. Select a date to see the breakdown."
          >
            {rows.map((day) => {
              const value = sum(day)
              const active = day === picked
              return (
                <button
                  key={day.day}
                  type="button"
                  aria-pressed={active}
                  aria-label={
                    date(day.day, true) +
                    ', ' +
                    num(value) +
                    ' total, ' +
                    num(day.bugs) +
                    ' bugs, ' +
                    num(day.feedback) +
                    ' feedback, ' +
                    num(day.tasks) +
                    ' tasks'
                  }
                  onClick={() => select(active ? undefined : day.day)}
                >
                  <span className="ix-tower">
                    {value > 0 && (
                      <span className="ix-count" aria-hidden>
                        {num(value)}
                      </span>
                    )}
                    <span className="ix-bar" style={{ height: (value / max) * 100 + '%' }}>
                      {fields.map(
                        (field) =>
                          day[field] > 0 && (
                            <span key={field} data-color={field} style={{ flex: day[field] }} />
                          ),
                      )}
                    </span>
                  </span>
                  <span className="ix-day">{Number(utc(day.day).slice(-2))}</span>
                </button>
              )
            })}
          </div>
          <div className="ix-legend" aria-live="polite" aria-atomic>
            <strong>
              {picked ? date(picked.day) : date(rows[0].day) + ' – ' + date(rows.at(-1)!.day)} ·{' '}
              {num(picked ? sum(picked) : sum(totals))} total
            </strong>
            {fields.map((field) => (
              <span key={field}>
                <i data-color={field} />
                {labels[field]} <b>{num((picked ?? totals)[field])}</b>
              </span>
            ))}
          </div>
          <div className="ix-hint">
            {picked ? (
              <button type="button" onClick={() => select(undefined)}>
                Show all 14 days
              </button>
            ) : (
              <span>Select a day for details.</span>
            )}
            <span>Today is still in progress.</span>
          </div>
        </>
      )}
    </section>
  )
}

function Stages({ data }: { data: IssueInsights }) {
  return (
    <section className="ix-card ix-stages">
      <div className="ix-heading">
        <h2>Ticket status</h2>
        <span>{num(data.total)} total</span>
      </div>
      <dl>
        {statuses.map((stage) => (
          <div key={stage}>
            <dt>{stage}</dt>
            <dd>{num(data.stages[stage])}</dd>
            <dd className="ix-track" aria-hidden>
              <div data-color={stage} style={{ width: (data.stages[stage] / data.total) * 100 + '%' }} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Workload({ people }: { people: IssueInsights['workload'] }) {
  const max = people.reduce((n, p) => Math.max(n, p.active), 1)
  return (
    <section className="ix-card ix-team">
      <h2>Team workload</h2>
      <p>Assigned active tickets by team member.</p>
      {!people.length ? (
        <div className="ix-quiet">
          <UsersRound aria-hidden />
          No active tickets are assigned.
        </div>
      ) : (
        <table aria-label="Active tickets assigned to each team member">
          <thead>
            <tr>
              <th scope="col">Assignee</th>
              <th scope="col">Active</th>
              <th scope="col">Ready for QA</th>
              <th scope="col">Overdue</th>
            </tr>
          </thead>
          <tbody>
            {[...people]
              .sort(
                (a, b) => b.active - a.active || b.overdue - a.overdue || a.name.localeCompare(b.name),
              )
              .map((person) => (
                <tr key={person.name}>
                  <th scope="row">
                    {person.name}
                    <div className="ix-track" aria-hidden>
                      <div style={{ width: (person.active / max) * 100 + '%' }} />
                    </div>
                  </th>
                  <td>{num(person.active)}</td>
                  <td>{num(person.ready)}</td>
                  <td data-urgent={person.overdue > 0}>{num(person.overdue)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Attention({ data, open }: { data: IssueInsights; open: Props['open'] }) {
  const today = utc(data.asOf)
  return (
    <section className="ix-card ix-attention">
      <h2>Needs attention</h2>
      <p>Up to six active tickets that are critical or overdue.</p>
      {!data.attention.length ? (
        <div className="ix-quiet">
          <CircleCheck aria-hidden />
          No critical or overdue tickets.
        </div>
      ) : (
        <ul>
          {data.attention.map((ticket) => {
            const due = ticket.dueDate?.slice(0, 10)
            const overdue = due && due < today
            const game = games.find((g) => g.id === ticket.game)
            return (
              <li key={ticket.id}>
                <button type="button" onClick={() => open(ticket.id)}>
                  <span className="ix-meta">
                    #{ticket.id} · {game?.name ?? ticket.game}
                  </span>
                  <strong>{ticket.title}</strong>
                  <span className="ix-flags">
                    {ticket.priority === 'Critical' && <b>Critical</b>}
                    {due && (
                      <time dateTime={due} data-urgent={!!overdue}>
                        {overdue ? 'Overdue' : 'Due'} {date(due, due.slice(0, 4) !== today.slice(0, 4))}
                      </time>
                    )}
                    <span>{ticket.assignee?.username ?? 'Unassigned'}</span>
                  </span>
                  <ArrowUpRight size={18} aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function Insights({ send, game, setGame, open }: Props) {
  const [version, reload] = useState(0)
  const [snapshot, setSnapshot] = useState<{
    game: string
    version: number
    data?: IssueInsights
    error?: string
  }>()
  const data = snapshot?.game === game ? snapshot.data : undefined
  const loading = snapshot?.game !== game || snapshot.version !== version
  const error = loading ? undefined : snapshot.error
  useEffect(() => {
    let stale = false
    async function read() {
      try {
        const result = await send(game ? { action: 'insights', game } : { action: 'insights' })
        if (!stale && result.insights) {
          setSnapshot({ game, version, data: result.insights })
          return
        }
        if (!stale)
          setSnapshot({
            game,
            version,
            error: result.error || 'Could not load insights. Please try again.',
          })
      } catch {
        if (!stale)
          setSnapshot({
            game,
            version,
            error: 'Could not load insights. Check your connection and try again.',
          })
      }
    }
    void read()
    return () => {
      stale = true
    }
  }, [game, send, version])
  return (
    <section className="qa-insights" aria-labelledby="ix-title">
      <header className="ix-header">
        <h1 id="ix-title">Insights</h1>
        <div className="ix-tools">
          <label>
            <Gamepad2 size={19} aria-hidden />
            <select
              aria-label="Filter insights by game"
              value={game}
              onChange={(e) => setGame(e.target.value)}
            >
              <option value="">All games</option>
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden />
          </label>
          <button
            type="button"
            title="Refresh insights"
            aria-label="Refresh insights"
            disabled={loading}
            onClick={() => reload((v) => v + 1)}
          >
            <RefreshCw aria-hidden size={17} />
          </button>
        </div>
      </header>
      {error && (
        <div className="ix-card ix-empty" role="alert">
          <CircleAlert aria-hidden />
          {error}
          <button type="button" onClick={() => reload((v) => v + 1)}>
            Try again
          </button>
        </div>
      )}
      {loading && !data && (
        <div className="ix-card ix-empty" role="status">
          <LoaderCircle className="ix-spin" aria-hidden />
          Loading insights…
        </div>
      )}
      {data && (
        <div aria-busy={loading}>
          <div className="ix-caption">
            {data.total > 0 && <span>Active includes every ticket except Done.</span>}
            <span role="status">
              {loading ? (
                'Refreshing…'
              ) : (
                <>
                  Updated{' '}
                  <time dateTime={data.asOf}>
                    {new Date(data.asOf).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                      timeZone: 'UTC',
                    })}{' '}
                    UTC
                  </time>
                </>
              )}
            </span>
          </div>
          {data.total === 0 ? (
            <div className="ix-card ix-empty" role="status">
              <ChartNoAxesColumn size={32} aria-hidden />
              <h2>No tickets yet</h2>
              <p>
                {game
                  ? 'This game has no tickets. Try another game or view the full workspace.'
                  : 'Create a ticket in Issues to start tracking activity and team workload.'}
              </p>
              {game && (
                <button type="button" onClick={() => setGame('')}>
                  View all games
                </button>
              )}
            </div>
          ) : (
            <>
              <Overview data={data} />
              <div className="ix-grid">
                <Trend key={game} days={data.trend} />
                <Stages data={data} />
                <Attention data={data} open={open} />
                <Workload people={data.workload} />
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
