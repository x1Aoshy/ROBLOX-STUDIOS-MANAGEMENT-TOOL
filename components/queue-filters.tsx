'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { games, kinds, priorities, statuses, type Filters } from '@/lib/model'

export const orders = {
  recent: 'Recently updated',
  oldest: 'Oldest first',
  priority: 'Highest priority',
}
export const mineLabels = { reported: 'Reported by me', assigned: 'Assigned to me' }
type Options = Omit<Filters, 'q' | 'page'>

export function QueueFilters({
  active,
  tester,
  apply,
}: {
  active: Options
  tester: boolean
  apply: (next: Options) => boolean
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Options>({})
  const count = [
    active.status,
    active.game,
    active.kind,
    active.priority,
    active.mine,
    active.order && active.order !== 'recent',
  ].filter(Boolean).length
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (value) setDraft(active)
        setOpen(value)
      }}
    >
      <Dialog.Trigger
        type="button"
        className="qb-icon"
        aria-label={count ? 'Filters and sorting, ' + count + ' active' : 'Filters and sorting'}
        title="Filters and sorting"
      >
        <SlidersHorizontal />
        {count > 0 && <i />}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="qi-overlay" />
        <Dialog.Content className="qb-filter-sheet" aria-describedby={undefined}>
          <header>
            <SlidersHorizontal size={18} />
            <Dialog.Title>Filters and sorting</Dialog.Title>
            <Dialog.Close type="button" aria-label="Cancel filters">
              <X size={18} />
            </Dialog.Close>
          </header>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (apply(draft)) setOpen(false)
            }}
          >
            <div className="qb-filters">
              <label className="qb-game-select">
                Game
                <select
                  value={draft.game ?? ''}
                  onChange={(e) => setDraft({ ...draft, game: e.target.value || undefined })}
                >
                  <option value="">All games</option>
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={draft.status ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, status: (e.target.value || undefined) as Filters['status'] })
                  }
                >
                  <option value="">All statuses</option>
                  {statuses.map((stage) => (
                    <option key={stage}>{stage}</option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select
                  value={draft.priority ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      priority: (e.target.value || undefined) as Filters['priority'],
                    })
                  }
                >
                  <option value="">All priorities</option>
                  {priorities.map((priority) => (
                    <option key={priority}>{priority}</option>
                  ))}
                </select>
              </label>
              <label>
                Type
                <select
                  value={draft.kind ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, kind: (e.target.value || undefined) as Filters['kind'] })
                  }
                >
                  <option value="">All types</option>
                  {kinds
                    .filter((kind) => !tester || kind !== 'Task')
                    .map((kind) => (
                      <option key={kind}>{kind}</option>
                    ))}
                </select>
              </label>
              <label>
                Ownership
                <select
                  value={draft.mine ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, mine: (e.target.value || undefined) as Filters['mine'] })
                  }
                >
                  <option value="">Everyone</option>
                  {!tester && <option value="assigned">{mineLabels.assigned}</option>}
                  <option value="reported">{mineLabels.reported}</option>
                </select>
              </label>
              <label className="qb-sort-select">
                Sort by
                <select
                  value={draft.order ?? 'recent'}
                  onChange={(e) => setDraft({ ...draft, order: e.target.value as Filters['order'] })}
                >
                  {Object.entries(orders).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <footer>
              <button type="button" onClick={() => setDraft({})}>
                Reset filters
              </button>
              <button type="submit">Apply filters</button>
            </footer>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
