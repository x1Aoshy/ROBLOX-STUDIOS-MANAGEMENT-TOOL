import type { EventRow, Ticket } from './model'

// Follow the filtered server order. A deep link can point outside this page.
export function ticketNeighbors(rows: readonly Pick<Ticket, 'id'>[], selected?: number) {
  const at = rows.findIndex(({ id }) => id === selected)
  return {
    previous: at > 0 ? rows[at - 1]?.id : undefined,
    next: at >= 0 ? rows[at + 1]?.id : undefined,
  }
}

// The opening event's evidence is shown with the original report.
export function timeline(events: readonly EventRow[], commentsOnly: boolean) {
  return events
    .filter((event) => (commentsOnly ? event.action === 'comment' : event.action !== 'created'))
    .sort((a, b) => a.id - b.id)
}
