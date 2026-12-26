import { games } from './model'

// Keep return navigation on this site and allow only identifiers the app understands.
export function issueNumber(value: string) {
  const match = /^#issue=([1-9]\d{0,9})$/.exec(value)
  return match && Number(match[1]) <= 2147483647 ? Number(match[1]) : undefined
}
export function gameInHash(value: string) {
  return games.find((game) => value === '#game=' + game.id)?.id
}
export function safeDestination(value: string | null | undefined) {
  if (!value) return ''
  if (
    issueNumber(value) ||
    gameInHash(value) ||
    ['#archive', '#discussion', '#insights', '#testers'].includes(value)
  )
    return value
  return ''
}
export function dashboardDestination(params: URLSearchParams) {
  const ticket = params.get('issue')
  if (ticket) return safeDestination('#issue=' + ticket)
  return safeDestination('#game=' + params.get('game'))
}
