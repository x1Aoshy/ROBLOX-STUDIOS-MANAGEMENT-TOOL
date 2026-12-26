import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareLegacy } from '../scripts/prepare-legacy'
import { games } from '../lib/model'

const bug = {
  id: 21,
  title: '  Menu overlaps  ',
  description: 'Screen is too narrow.',
  type: 'Bug',
  status: 'Fixed Pending to test',
  severity: 'Moderate',
  platform: 'Mobile',
  createdat: '2024-10-01 12:13:14.123456+00',
}
const task = {
  id: 21,
  title: 'Check the shop layout',
  description: null,
  status: 'Waiting Approval',
  priority: 'High',
  dueDate: '2024-10-09',
}
const bugMap = { source: 'bug_reports', id: 21, game: games[0].id }
const taskMap = { source: 'tasks', id: 21, game: games[1].id }
const both = { tasks: [task], bug_reports: [bug] }
test('raw rows match the owner review contract, with no implicit game or ticket links', () => {
  assert.deepEqual(prepareLegacy(both), [
    {
      ref: 'bug_reports:21',
      kind: 'Bug',
      title: 'Menu overlaps',
      description: bug.description,
      oldStatus: bug.status,
      priority: 'Medium',
      platform: 'Mobile',
      reported: '2024-10-01T12:13:14.123456+00:00',
      dueDate: null,
      ticket: null,
      game: null,
    },
    {
      ref: 'tasks:21',
      kind: 'Task',
      title: task.title,
      description: '',
      oldStatus: task.status,
      priority: 'High',
      platform: 'All',
      reported: null,
      dueDate: '2024-10-09',
      ticket: null,
      game: null,
    },
  ])
  assert.equal(bug.title, '  Menu overlaps  ')
})
test('retains short descriptions, original states, and optional timestamps', () => {
  for (const description of ['', 'X', 'OK', '1234', null]) {
    const [issue] = prepareLegacy({
      bug_reports: [
        {
          ...bug,
          description,
          status: 'Verified Fixed',
          type: 'Feedback',
          severity: null,
          platform: null,
          createdat: null,
        },
      ],
    })
    assert.equal(issue.oldStatus, 'Verified Fixed')
    assert.equal(issue.description, description ?? '')
    assert.equal(issue.kind, 'Feedback')
    assert.equal(issue.platform, 'All')
    assert.equal(issue.priority, 'Medium')
    assert.equal(issue.reported, null)
  }
})
test('stable references distinguish identical IDs and only explicit assignments link a game', () => {
  const changed = prepareLegacy({
    tasks: [{ ...task, title: 'A new title', game: games[3].id, ticket: 12 }],
  })
  assert.equal(changed[0].ref, 'tasks:21')
  assert.equal(changed[0].game, null)
  assert.equal(changed[0].ticket, null)
  assert.deepEqual(
    prepareLegacy(both, [bugMap]).map((i) => i.game),
    [bugMap.game, null],
  )
  assert.deepEqual(
    prepareLegacy(both, [taskMap, bugMap]).map((i) => i.game),
    [bugMap.game, taskMap.game],
  )
})
test('rejects invalid or duplicate assignments, mixed exports and mismatched tables', () => {
  for (const map of [
    [bugMap, bugMap],
    [{ ...taskMap, id: 22 }],
    [{ ...taskMap, game: '123' }],
    [{ ...taskMap, game: Number(taskMap.game) }],
    [{ ...taskMap, source: 'messages' }],
    [{ ...taskMap, extra: 'hidden' }],
  ]) {
    assert.throws(() => prepareLegacy(both, map))
  }
  assert.throws(() => prepareLegacy({ ...both, users: [] }))
  assert.throws(() => prepareLegacy({ ...both, messages: [] }))
  assert.throws(() => prepareLegacy({ tasks: [task, task] }))
  assert.throws(() => prepareLegacy({ tasks: [bug] }), /other table/)
  assert.throws(() => prepareLegacy({ bug_reports: [task] }), /other table/)
  assert.throws(() => prepareLegacy({ tasks: [] }), /No issues/)
})
test('rejects ambiguous timestamps, unknown enums, invalid dates, overlong fields and nonportable IDs', () => {
  for (const changes of [
    { id: 0 },
    { id: 1.1 },
    { id: Number.MAX_SAFE_INTEGER + 1 },
    { id: '21' },
    { title: 'a' },
    { title: 'x'.repeat(141) },
    { description: 'x'.repeat(4001) },
    { description: 'abc\0def' },
    { description: 'title\ud800' },
    { createdat: '2025-02-29T00:00:00Z' },
    { createdat: '2025-01-01T00:00:00' },
    { createdAt: '2025-01-01T00:00:00Z' },
    { status: '' },
    { type: 'Task' },
    { severity: 'highest' },
    { platform: 'Other' },
  ]) {
    assert.throws(() => prepareLegacy({ bug_reports: [{ ...bug, ...changes }] }))
  }
  assert.throws(() => prepareLegacy({ tasks: [{ ...task, dueDate: '2024-02-30' }] }))
})
test('only ticket fields enter review, never login data, actors, chats, files or timeline text', () => {
  const marker = 'private-fixture'
  const extras = {
    password: marker,
    email: marker,
    auth_id: marker,
    chat: marker,
    adminNotes: marker,
    role: marker,
    unknown: marker,
  }
  const data = prepareLegacy({
    bug_reports: [
      {
        ...bug,
        ...extras,
        reporterid: marker,
        adminId: marker,
        admincomment: marker,
        files: [{ url: marker }],
      },
    ],
    tasks: [
      {
        ...task,
        ...extras,
        devId: marker,
        devFiles: [marker],
        adminFiles: [marker],
        progressMessage: marker,
        timeline: [marker],
        feedback: marker,
      },
    ],
  })
  assert.ok(!JSON.stringify(data).includes(marker))
})
