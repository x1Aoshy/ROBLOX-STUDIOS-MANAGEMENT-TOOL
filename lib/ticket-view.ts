import type { EventRow, Person, Ticket } from './model'
import { issueNumber } from './destination'

// Only turn an explicit ticket key or a copied Bug Panel link into a direct-open action.
export function ticketReference(value: string) {
  const normalized = value.trim().replace(/^https:\/\/bugs\.gobigstudios\.org\/(?=#issue=)/i, '')
  return issueNumber(normalized.replace(/^(?:#?GB-|#)(?=\d)/i, '#issue='))
}

// Follow the filtered server order. A deep link can point outside this page.
export function ticketNeighbors(rows: readonly Pick<Ticket, 'id'>[], selected?: number) {
  const at = rows.findIndex(({ id }) => id === selected)
  return {
    previous: at > 0 ? rows[at - 1]?.id : undefined,
    next: at >= 0 ? rows[at + 1]?.id : undefined,
  }
}

// The opening event's evidence is shown with the original report.
export function timeline(events: readonly EventRow[], commentsOnly: boolean, search = '') {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return events
    .filter((event) => {
      if (event.action === 'created' || (commentsOnly && event.action !== 'comment')) return false
      if (!words.length) return true
      const text = ['@' + event.actor.username, event.actor.role, event.action, event.note]
        .join(' ')
        .toLowerCase()
      return words.every((word) => text.includes(word))
    })
    .sort((a, b) => a.id - b.id)
}

export function replyDraft(draft: string, username: string) {
  const tag = '@' + username
  const mentions = draft.match(/(?<![A-Za-z0-9_.+@-])@[A-Za-z0-9_.-]{2,33}(?![A-Za-z0-9_.@-])/g)
  if (mentions?.some((name) => name.toLowerCase() === tag.toLowerCase())) return draft
  return tag + ' ' + draft
}

// Both the quick editor and the details pane must agree on who can own a ticket.
export function assignmentOptions(members: readonly Person[], current: Person | null) {
  const eligible = members.filter((member) => member.role !== 'Tester')
  const inactive = current && !eligible.some((member) => member.id === current.id) ? current : null
  return { eligible, inactive }
}
