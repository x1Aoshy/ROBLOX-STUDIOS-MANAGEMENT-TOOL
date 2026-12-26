import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ticketNeighbors, timeline } from '../lib/ticket-view'
import type { EventRow } from '../lib/model'

test('previous and next respect the active queue, its ordering and page boundaries', () => {
  const page = [{ id: 8 }, { id: 79 }, { id: 2 }]
  assert.deepEqual(ticketNeighbors(page, 79), { previous: 8, next: 2 })
  assert.deepEqual(ticketNeighbors(page, 8), { previous: undefined, next: 79 })
  assert.deepEqual(ticketNeighbors(page, 2), { previous: 79, next: undefined })
  for (const rows of [page, [], [{ id: 23 }]])
    assert.deepEqual(ticketNeighbors(rows, 23), { previous: undefined, next: undefined })
})

test('the timeline shows the original evidence only in the report, and preserves the full source history', () => {
  function event(id: number, action: EventRow['action']): EventRow {
    return {
      id,
      action,
      at: '2026-11-20T02:03:04.000Z',
      actor: { id: 'team', role: 'Tester', username: 'Tester' },
      image: id === 1 || id === 2,
      note: '',
    }
  }
  const events = [
    event(5, 'vote'),
    event(4, 'comment'),
    event(3, 'change'),
    event(1, 'created'),
    event(2, 'comment'),
  ]
  assert.deepEqual(
    timeline(events, false).map((e) => e.id),
    [2, 3, 4, 5],
  )
  assert.deepEqual(
    timeline(events, true).map((e) => e.id),
    [2, 4],
  )
  assert.equal(timeline(events, true)[0].image, true)
  assert.deepEqual(
    events.map((e) => e.id),
    [5, 4, 3, 1, 2],
  )
  assert.deepEqual(timeline([event(1, 'created')], false), [])
})
