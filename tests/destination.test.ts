import test from 'node:test'
import assert from 'node:assert/strict'
import { dashboardDestination, issueNumber, safeDestination, gameInHash } from '../lib/destination'
import { games } from '../lib/model'

test('a studio link returns to the selected game or ticket after Zoho', () => {
  for (const { id } of games) {
    const route = dashboardDestination(new URLSearchParams({ game: id }))
    assert.equal(gameInHash(route), id)
    assert.equal(safeDestination(route), route)
  }
  assert.equal(issueNumber(dashboardDestination(new URLSearchParams({ issue: '13' }))), 13)
  for (const name of ['archive', 'discussion', 'insights', 'testers'])
    assert.equal(safeDestination('#' + name), '#' + name)
})
test('never carry an invite code, url, malformed ticket or unknown game through sign-in', () => {
  for (const name of [
    null,
    undefined,
    '#invite=' + 'a'.repeat(64),
    '#issue=2147483648',
    '#issue=1?next=//example.com',
    '#issue=0',
    '#game=4567',
    'https://example.com/',
    '#game=' + games[0].id + '&url=anything',
    '//another-domain.test/',
    '#discussion\n',
  ])
    assert.equal(safeDestination(name), '')
  assert.equal(dashboardDestination(new URLSearchParams({ issue: '1/../', game: games[0].id })), '')
})
