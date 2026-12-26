import test from 'node:test'
import assert from 'node:assert/strict'
import {
  dashboardDestination,
  issueNumber,
  safeDestination,
  gameInHash,
  workspaceHash,
  workspacePage,
} from '../lib/destination'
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

test('navigation, reload and Zoho return keep the game on every workspace page', () => {
  for (const page of ['', '#discussion', '#insights', '#testers', '#archive'] as const) {
    for (const { id } of games) {
      const hash = workspaceHash(page, id)
      assert.equal(gameInHash(hash), id)
      assert.equal(workspacePage(hash), page)
      assert.equal(safeDestination(hash), hash)
      assert.equal(workspaceHash(page, 'unknown'), page || '#')
      for (const bad of [
        hash + '&game=' + id,
        hash + '&url=//example.com',
        hash + '#invite=ignored',
        '#archive?game=1',
        '#issue=1?game=' + id,
      ]) {
        assert.equal(gameInHash(bad), undefined)
        assert.equal(workspacePage(bad), '')
        assert.equal(safeDestination(bad), '')
      }
    }
  }
})
test('both login methods keep internal targets and exclude portfolio-only games', () => {
  const target = workspaceHash('#discussion', games[0].id)
  for (const method of ['zoho', 'password', '']) {
    assert.equal(dashboardDestination(new URLSearchParams({ method, target })), target)
    assert.equal(dashboardDestination(new URLSearchParams({ method, target: '#issue=42' })), '#issue=42')
    for (const id of ['8473646150', '10447471170']) {
      assert.equal(dashboardDestination(new URLSearchParams({ method, game: id })), '')
      assert.equal(dashboardDestination(new URLSearchParams({ method, target: '#game=' + id })), '')
    }
  }
})
