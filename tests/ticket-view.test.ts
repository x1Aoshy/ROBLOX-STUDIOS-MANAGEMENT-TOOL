import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assignmentOptions,
  replyDraft,
  ticketNeighbors,
  ticketReference,
  timeline,
} from '../lib/ticket-view'
import type { EventRow } from '../lib/model'

test('direct-open accepts Bug Panel ticket keys and canonical URLs, leaving plain searches untouched', () => {
  for (const text of [
    '#GB-347',
    'gb-347 ',
    '#347',
    '#issue=347',
    'https://bugs.gobigstudios.org/#issue=347',
  ])
    assert.equal(ticketReference(text), 347)
  for (const text of [
    '347',
    '#0',
    '#GB-2147483648',
    'game #22',
    '#GB-3 x',
    '#issue=3&next=1',
    'https://example.com/#issue=3',
    'https://bugs.gobigstudios.org/GB-3',
  ])
    assert.equal(ticketReference(text), undefined)
})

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

test('search matches a teammate and words in the same visible history entry', () => {
  const actor = { id: 'team', role: 'Developer', username: 'Sung' } as const
  const base = { at: '2026-12-15T12:00:00.000Z', actor, note: 'Crash on Xbox', image: false }
  const rows: EventRow[] = [
    { ...base, id: 1, action: 'created' },
    { ...base, id: 3, action: 'change', note: 'Ready for QA' },
    { ...base, id: 2, action: 'comment' },
  ]
  assert.deepEqual(timeline(rows, false, '  XBOX  @sung '), [rows[2]])
  assert.deepEqual(timeline(rows, false, 'developer qa'), [rows[1]])
  assert.deepEqual(timeline(rows, true, 'qa'), [])
  assert.deepEqual(timeline(rows, false, 'xbox qa'), [])
  assert.deepEqual(timeline(rows, true, '  '), [rows[2]])
  assert.deepEqual(timeline(rows, false, '.*'), [])
})

test('replying preserves the draft, avoids duplicate mentions and distinguishes similar names', () => {
  assert.equal(replyDraft('', 'Sung'), '@Sung ')
  assert.equal(replyDraft('Fixed\nin 1.3', 'Sung'), '@Sung Fixed\nin 1.3')
  assert.equal(replyDraft('Thanks @SUNG!', 'Sung'), 'Thanks @SUNG!')
  assert.equal(replyDraft('Thanks @Sung.dev', 'Sung'), '@Sung Thanks @Sung.dev')
  assert.equal(replyDraft('j@sung.org', 'Sung'), '@Sung j@sung.org')
})

test('assignment excludes testers while preserving an unavailable current assignee for display', () => {
  const admin = { id: 'a', role: 'Admin', username: 'PersonA' } as const
  const developer = { id: 'b', role: 'Developer', username: 'PersonB' } as const
  const tester = { id: 'c', role: 'Tester', username: 'PersonC' } as const
  const members = [admin, tester, developer]
  assert.deepEqual(assignmentOptions(members, admin), { eligible: [admin, developer], inactive: null })
  assert.deepEqual(assignmentOptions(members, tester).inactive, tester)
  assert.deepEqual(assignmentOptions([admin], developer).inactive, developer)
  assert.deepEqual(assignmentOptions([], null), { eligible: [], inactive: null })
})
