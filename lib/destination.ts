import { games } from './model'

// Keep return navigation on this site and allow only identifiers the app understands.
export function issueNumber(value: string) {
  const match = /^#issue=([1-9]\d{0,9})$/.exec(value)
  return match && Number(match[1]) <= 2147483647 ? Number(match[1]) : undefined
}
const pages = ['#archive', '#discussion', '#insights', '#testers'] as const
export type Page = '' | (typeof pages)[number]
export function workspaceHash(page: Page, id: string) {
  if (!games.some((game) => game.id === id)) return page || '#'
  return (page ? page + '?game=' : '#game=') + id
}
export function gameInHash(value: string) {
  return games.find(
    ({ id }) => value === '#game=' + id || pages.some((page) => value === page + '?game=' + id),
  )?.id
}
export function workspacePage(value: string): Page {
  return (
    pages.find((page) => value === page || (value.startsWith(page + '?game=') && !!gameInHash(value))) ??
    ''
  )
}
export function safeDestination(value: string | null | undefined) {
  if (!value) return ''
  if (issueNumber(value) || gameInHash(value) || workspacePage(value)) return value
  return ''
}
export function dashboardDestination(params: URLSearchParams) {
  if (params.has('target')) return safeDestination(params.get('target'))
  const ticket = params.get('issue')
  if (ticket) return safeDestination('#issue=' + ticket)
  return safeDestination('#game=' + params.get('game'))
}
