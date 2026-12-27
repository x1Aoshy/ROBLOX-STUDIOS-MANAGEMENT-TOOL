'use client'

import { useState, useId, useRef, type ReactNode } from 'react'
import { Ellipsis, LoaderCircle, UserRoundPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { assignmentOptions } from '@/lib/ticket-view'
import {
  priorities,
  statuses,
  type Ticket,
  type Viewer,
  type Send,
  type Person,
  type IssueAction,
} from '@/lib/model'

export type QuickAccess = { viewer: Viewer; members: Person[]; send: Send; refresh: () => void }

export function QuickAction({
  access,
  item,
  children,
  active,
}: {
  access: QuickAccess
  item: Ticket
  children: ReactNode
  active?: boolean
}) {
  const { viewer, members, send, refresh } = access
  const [editing, set] = useState(false)
  const [busy, lock] = useState(false)
  const [result, saved] = useState<Ticket>()
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  if (viewer.role === 'Tester' || active) return <div className="qt-row">{children}</div>
  const latest = result && result.version > item.version ? result : item
  const { eligible, inactive } = assignmentOptions(members, latest.assignee)
  const caption = 'GB-' + item.id
  const admin = viewer.role === 'Admin'
  async function change(
    patch: Partial<Pick<Extract<IssueAction, { action: 'change' }>, 'priority' | 'status' | 'assignee'>>,
  ) {
    if (busy) return
    if (
      patch.status === 'Done' &&
      latest.status === 'Ready for QA' &&
      !window.confirm('Close ' + caption + ' without waiting for three passing votes?')
    )
      return
    lock(true)
    try {
      const next = await send({ action: 'change', id: latest.id, version: latest.version, ...patch })
      if (!next.issue) toast.error(next.error || 'Could not update ' + caption + '.')
      else {
        saved(next.issue)
        toast.success(caption + ' updated')
      }
    } catch {
      toast.error('Could not confirm changes to ' + caption + '. Refresh before trying again.')
    } finally {
      lock(false)
      refresh()
    }
  }
  return (
    <div
      className="qt-row"
      data-open={editing || undefined}
      onKeyDown={(event) => {
        if (
          !editing ||
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          event.nativeEvent.isComposing
        )
          return
        event.stopPropagation()
        set(false)
        trigger.current?.focus()
      }}
    >
      {children}
      <button
        type="button"
        ref={trigger}
        className="qt-quick"
        title={'Quick actions for ' + caption}
        onClick={() => set(!editing)}
        aria-label={'Quick actions for ' + caption}
        aria-expanded={editing}
        aria-controls={editing ? id : undefined}
      >
        {editing ? <X size={16} /> : <Ellipsis size={18} />}
      </button>
      {editing && (
        <div
          id={id}
          className="qt-changes"
          role="group"
          aria-label={'Update ' + caption}
          aria-busy={busy}
        >
          <label>
            Status
            <select
              value={latest.status}
              disabled={busy}
              onChange={(e) => void change({ status: e.target.value as Ticket['status'] })}
            >
              {statuses
                .filter((s) => admin || s !== 'Done' || latest.status === 'Done')
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </label>
          <label>
            Priority
            <select
              value={latest.priority}
              disabled={busy}
              onChange={(e) => void change({ priority: e.target.value as Ticket['priority'] })}
            >
              {priorities.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {admin ? (
            <label>
              Assignee
              <select
                disabled={busy}
                value={latest.assignee?.id ?? ''}
                onChange={(e) => void change({ assignee: e.target.value || null })}
              >
                <option value="">Unassigned</option>
                {inactive && (
                  <option disabled value={inactive.id}>
                    {inactive.username}
                  </option>
                )}
                {eligible.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.username}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            !latest.assignee && (
              <button type="button" disabled={busy} onClick={() => void change({ assignee: viewer.id })}>
                <UserRoundPlus size={14} />
                Assign to me
              </button>
            )
          )}
          <span role="status">
            {busy ? (
              <>
                <LoaderCircle size={12} />
                Saving…
              </>
            ) : (
              'Saves immediately'
            )}
          </span>
        </div>
      )}
    </div>
  )
}
