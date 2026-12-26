import { games, type PlaytestData } from './model'

// Keep return navigation on this site and allow only identifiers the app understands.
export function issueNumber(value: string) {
  const match = /^#issue=([1-9]\d{0,9})$/.exec(value)
  return match && Number(match[1]) <= 2147483647 ? Number(match[1]) : undefined
}
const pages = ['#archive', '#discussion', '#insights', '#testers', '#playtests'] as const
export type Page = '' | (typeof pages)[number]
export function workspaceHash(page: Page, id: string) {
  if (!games.some((game) => game.id === id)) return page || '#'
  return (page ? page + '?game=' : '#game=') + id
}
export function messageInHash(value: string) {
  const match = /^#discussion\?game=(\d+)&message=([1-9]\d{0,9})$/.exec(value)
  return match && games.some((g) => g.id === match[1]) && Number(match[2]) < 2147483647
    ? Number(match[2])
    : undefined
}
function playtestTarget(value: string) {
  const match =
    /^#playtests\?game=(\d+)&(playtest|release)=([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/.exec(
      value,
    )
  return match && games.some((g) => g.id === match[1]) ? match : undefined
}
export function playtestInHash(value: string) {
  const target = playtestTarget(value)
  return target?.[2] === 'playtest' ? target[3] : undefined
}
export function releaseInHash(value: string) {
  const target = playtestTarget(value)
  return target?.[2] === 'release' ? target[3] : undefined
}
export function selectedRelease(data: PlaytestData, release?: string, playtest?: string) {
  // A stale or inaccessible deep link must not select another editable release.
  if (playtest) {
    const match = data.sessions.find((s) => s.id === playtest)
    return data.releases.find((r) => r.id === match?.release)
  }
  if (release) return data.releases.find((r) => r.id === release)
  return data.releases.find((r) => !r.publishedAt) ?? data.releases[0]
}
export function studioHref(game: string, release?: string, releases = false) {
  const root =
    process.env.NODE_ENV === 'development'
      ? 'http://127.0.0.1:3000/dashboard'
      : 'https://panel.gobigstudios.org/'
  if (!games.some((g) => g.id === game)) return root
  if (release && releaseInHash('#playtests?game=' + game + '&release=' + release))
    return root + '#releases?game=' + game + '&release=' + release
  return root + (releases ? '#releases?game=' : '#overview?game=') + game
}
export function gameInHash(value: string) {
  if (messageInHash(value) || playtestTarget(value)) value = value.split('&')[0]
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
