'use client'
import { useState, useEffect, useRef } from 'react'
import {
  Bug,
  ChartNoAxesCombined,
  Archive as ArchiveIcon,
  Users,
  MessagesSquare,
  LogOut,
  KeyRound,
  ArrowUpRight,
  CloudOff,
  PanelTop,
} from 'lucide-react'

import { issueNumber, gameInHash, workspaceHash, workspacePage, type Page } from '@/lib/destination'
import { toast } from 'sonner'
import { Brand } from './brand'
import { ThemeToggle } from './theme-toggle'
import { TesterPassword } from './tester-password'
import { Queue } from './queue'
import { People } from './people'
import { Discussion } from './discussion'
import { Insights } from './insights'
import { Archive } from './archive'
import { IssueDialog, IssuePane } from './issue'
import type { Send, Viewer, Person } from '@/lib/model'

const links = [
  ['Issues', '', Bug],
  ['Insights', '#insights', ChartNoAxesCombined],
  ['Discussion', '#discussion', MessagesSquare],
  ['Testers', '#testers', Users],
] as const
type Account = { viewer: Viewer; members: Person[] }
type TicketId = number | 'new'
function Header({
  game,
  send,
  viewer,
  page,
  signOut,
}: {
  game: string
  send: Send
  viewer: Viewer
  page: Page
  signOut: () => Promise<void>
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const [settings, setSettings] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const outside = (e: Event) => {
      if (menu.current && !menu.current.contains(e.target as Node)) menu.current.open = false
    }
    function esc(e: KeyboardEvent) {
      if (menu.current?.open && e.key === 'Escape') {
        menu.current.open = false
        menu.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [])

  return (
    <header className="app-topbar">
      <div className="app-head">
        <a href={workspaceHash('', game)} className="app-name" aria-label="GoBig Bug Panel">
          <Brand />
          <span>Bug Panel</span>
        </a>
        <nav className="app-pages" aria-label="Workspace">
          {links.map(([label, href, Icon]) =>
            (href === '#testers' && viewer.role !== 'Admin') ||
            (href === '#insights' && viewer.role === 'Tester') ? null : (
              <a
                key={label}
                href={workspaceHash(href, game)}
                aria-current={page === href ? 'page' : undefined}
              >
                <Icon aria-hidden size={20} />
                <span>{label}</span>
              </a>
            ),
          )}
        </nav>
        <footer className="app-account">
          {viewer.owner && (
            <a
              aria-label="History archive"
              title="History archive"
              className="rail-action"
              href={workspaceHash('#archive', game)}
              aria-current={page === '#archive' ? 'page' : undefined}
            >
              <ArchiveIcon size={19} />
            </a>
          )}
          {viewer.role !== 'Tester' && (
            <a
              className="rail-action"
              aria-label="Studio panel"
              title="Studio panel"
              href={'https://panel.gobigstudios.org/' + (game ? '#overview?game=' + game : '')}
            >
              <PanelTop size={19} />
            </a>
          )}
          <ThemeToggle compact />
          <details ref={menu}>
            <summary aria-label={'Account menu for ' + viewer.username}>
              <span aria-hidden className="app-avatar">
                {viewer.username.slice(0, 2).toUpperCase()}
              </span>
            </summary>
            <div className="app-dropdown">
              <div>
                <strong>{viewer.username}</strong>
                <span>{viewer.role}</span>
              </div>
              {viewer.owner && (
                <a
                  href={workspaceHash('#archive', game)}
                  onClick={() => {
                    if (menu.current) menu.current.open = false
                  }}
                >
                  History archive <ArchiveIcon size={17} />
                </a>
              )}
              <ThemeToggle />
              {viewer.role === 'Tester' && (
                <button
                  onClick={() => {
                    if (menu.current) menu.current.open = false
                    setSettings(true)
                  }}
                  disabled={busy}
                  aria-haspopup="dialog"
                >
                  Change password <KeyRound size={16} aria-hidden />
                </button>
              )}
              {viewer.role !== 'Tester' && (
                <a href={'https://panel.gobigstudios.org/' + (game ? '#overview?game=' + game : '')}>
                  Studio panel <ArrowUpRight size={17} />
                </a>
              )}
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  await signOut()
                  setBusy(false)
                }}
              >
                {busy ? 'Signing out…' : 'Sign out'}
                <LogOut size={16} />
              </button>
            </div>
          </details>
          {viewer.role === 'Tester' && settings && (
            <TesterPassword
              username={viewer.username}
              send={send}
              close={() => {
                setSettings(false)
                menu.current?.querySelector('summary')?.focus()
              }}
            />
          )}
        </footer>
      </div>
    </header>
  )
}

function currentPage(viewer: Viewer) {
  const requested = workspacePage(location.hash)
  if (requested === '#archive' && !viewer.owner) return ''
  if (requested === '#testers' && viewer.role !== 'Admin') return ''
  if (requested === '#insights' && viewer.role === 'Tester') return ''
  return requested
}

export function Board({
  account,
  send,
  signOut,
}: {
  account: Account
  send: Send
  signOut: () => Promise<void>
}) {
  const { viewer, members } = account
  const [page, setPage] = useState<Page>(() => currentPage(viewer))
  const [game, chooseGame] = useState(() => gameInHash(location.hash) ?? '')
  const [issue, setIssue] = useState<TicketId | undefined>(() => issueNumber(location.hash))
  const [revision, setRevision] = useState(0)
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const savedHash = useRef(location.hash)
  const dirty = useRef(false)
  const saving = useRef(false)
  const confirmLeave = () => {
    if (saving.current) {
      toast.info('Finishing your changes…')
      return false
    }
    return !dirty.current || window.confirm('Discard unsaved changes to this ticket?')
  }
  const markDirty = (value: boolean) => {
    dirty.current = value
  }
  const markBusy = (value: boolean) => {
    saving.current = value
  }
  function remember(hash: string, push = false) {
    if (push) history.pushState(history.state, '', hash)
    else history.replaceState(history.state, '', hash)
    savedHash.current = location.hash
  }
  function setGame(id: string) {
    chooseGame(id)
    if (!issue) remember(workspaceHash(page, id))
  }
  function show(id?: TicketId, force = false) {
    if (id === issue) return true
    if (!force && !confirmLeave()) return false
    const hash = typeof id === 'number' ? '#issue=' + id : workspaceHash(page, game)
    remember(hash, typeof id === 'number' && !page && !issue)
    setIssue(id)
    if (!id && typeof issue === 'number') {
      requestAnimationFrame(() =>
        document.getElementById('queue-ticket-' + issue)?.focus({ preventScroll: true }),
      )
    }
    return true
  }
  const update = (id: number) => {
    setRevision((n) => n + 1)
    if (id !== issue) show(id, true)
  }
  useEffect(() => {
    const navigate = () => {
      if (savedHash.current !== location.hash && !confirmLeave()) {
        history.replaceState(history.state, '', savedHash.current || '#')
        return
      }
      savedHash.current = location.hash
      const ticket = issueNumber(location.hash)
      setPage(currentPage(viewer))
      if (!ticket) chooseGame(gameInHash(location.hash) ?? '')
      setIssue(ticket)
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.getElementById('main')?.focus({ preventScroll: true })
    }
    const leaving = (e: BeforeUnloadEvent) => {
      if (dirty.current || saving.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const check = () => {
      setOffline(!navigator.onLine)
      if (navigator.onLine) setRevision((n) => n + 1)
    }
    window.addEventListener('offline', check)
    window.addEventListener('online', check)
    window.addEventListener('hashchange', navigate)
    window.addEventListener('beforeunload', leaving)
    return () => {
      window.removeEventListener('offline', check)
      window.removeEventListener('online', check)
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('beforeunload', leaving)
    }
  }, [viewer])
  const selected = typeof issue === 'number' ? issue : undefined
  const props = { send, viewer, members, game, markDirty, markBusy, changed: update }
  return (
    <div
      className={'app-shell' + (page ? '' : ' app-tickets') + (selected && !page ? ' app-reading' : '')}
    >
      <a
        className="app-skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <Header
        {...{ viewer, page, game, send }}
        signOut={async () => {
          if (confirmLeave()) await signOut()
        }}
      />
      {offline && (
        <div role="status" className="app-offline">
          <CloudOff size={17} />
          You’re offline. Reconnect before submitting changes.
        </div>
      )}
      <main id="main" tabIndex={-1} className={'app-main' + (page ? ' app-wrap' : ' app-workdesk')}>
        {page === '#archive' && viewer.owner ? (
          <Archive key={revision} send={send} open={show} />
        ) : page === '#insights' && viewer.role !== 'Tester' ? (
          <>
            <Insights key={revision} {...{ send, game, setGame }} open={show} />
            {viewer.owner && (
              <a className="app-history" href={workspaceHash('#archive', game)}>
                <ArchiveIcon size={17} /> Review historical tickets <ArrowUpRight size={15} />
              </a>
            )}
          </>
        ) : page === '#testers' && viewer.role === 'Admin' ? (
          <People send={send} />
        ) : page === '#discussion' ? (
          <Discussion {...{ game, setGame, viewer, send }} />
        ) : (
          <Queue
            {...{ game, setGame, viewer, send, revision, selected }}
            create={() => show('new')}
            open={show}
            close={() => show()}
          >
            {selected !== undefined && <IssuePane {...props} id={selected} close={() => show()} />}
          </Queue>
        )}
      </main>
      {issue && (page || issue === 'new') && (
        <IssueDialog {...props} id={issue} close={() => show(undefined, true)} />
      )}
    </div>
  )
}
