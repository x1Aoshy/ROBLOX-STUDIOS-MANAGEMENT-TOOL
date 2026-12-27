import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { QuickAction } from '../components/quick-action'
import { QueueFilters } from '../components/queue-filters'
import { Activity, TicketReport } from '../components/ticket-thread'
import { games, type TicketDetail, type Viewer } from '../lib/model'

const at = '2026-10-03T12:00:00.000Z'
const admin: Viewer = { id: 'a', username: 'Amanda', role: 'Admin', expires: at }
const tester: Viewer = { id: 'b', username: 'Taylor', role: 'Tester', expires: at }
const ticket: TicketDetail = {
  id: 44,
  game: games[0].id,
  title: 'Mobile scoreboard',
  description: 'The scoreboard covers the screen.',
  steps: '',
  expected: '',
  actual: '',
  build: '',
  platform: 'Mobile',
  reporter: tester,
  assignee: admin,
  kind: 'Bug',
  status: 'Open',
  priority: 'High',
  createdAt: at,
  updatedAt: at,
  comments: 2,
  yes: 0,
  no: 0,
  round: 1,
  version: 1,
  dueDate: null,
  vote: null,
  activity: [
    { actor: tester, id: 1, at, note: 'Vote screen overlaps', action: 'comment', image: false },
    { actor: admin, id: 2, at, note: 'Fixed', action: 'comment', image: false },
  ],
}

test('history exposes search and allows replying to teammates without self-mentions', () => {
  const noop = () => {}
  const activity = render(
    createElement(Activity, {
      ticket,
      viewer: admin,
      jump: noop,
      reply: noop,
      search: '',
      setSearch: noop,
    }),
  )
  assert.match(activity, /aria-label="Reply to @Taylor"/)
  assert.doesNotMatch(activity, /aria-label="Reply to @Amanda"/)
  assert.match(activity, /aria-label="Search history"/)
  const report = render(createElement(TicketReport, { ticket, reply: noop }))
  assert.match(report, /aria-label="Reply to @Taylor"/)
  assert.doesNotMatch(render(createElement(TicketReport, { ticket })), /Reply to @/)
})

test('the same row renders for testers and staff, with quick actions limited to inactive staff rows', () => {
  for (const viewer of [tester, admin]) {
    const access = { viewer, members: [admin, tester], refresh: () => {}, send: async () => ({}) }
    for (const active of [false, true]) {
      const props: ComponentProps<typeof QuickAction> = {
        item: ticket,
        access,
        active,
        children: ticket.title,
      }
      const row = render(createElement(QuickAction, props))
      assert.match(row, /class="qt-row"/)
      assert.equal(row.includes('Quick actions'), !active && viewer.role === 'Admin')
    }
  }
})

test('the filter control announces the active options and excludes default sorting', () => {
  const trigger = render(
    createElement(QueueFilters, {
      active: { status: 'Open', kind: 'Feedback', order: 'recent' },
      tester: true,
      apply: () => true,
    }),
  )
  assert.match(trigger, /aria-label="Filters and sorting, 2 active"/)
})
