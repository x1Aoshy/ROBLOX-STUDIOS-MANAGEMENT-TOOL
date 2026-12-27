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
  Gamepad2,
} from 'lucide-react'

import {
  issueNumber,
  gameInHash,
  messageInHash,
  playtestInHash,
  releaseInHash,
  studioHref,
  workspaceHash,
  workspacePage,
  type Page,
} from '@/lib/destination'
import { Notifications, TesterHistory } from './inbox'
import { Playtests } from './playtests'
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
  ['Playtests', '#playtests', Gamepad2],
  ['Insights', '#insights', ChartNoAxesCombined],
  ['Discussion', '#discussion', MessagesSquare],
  ['Testers', '#testers', Users],
] as const
type Account = { viewer: Viewer; members: Person[] }
type TicketId = number | 'new'
function Header({
  game,
  release,
  send,
  viewer,
  page,
  signOut,
}: {
  game: string
  release?: string
  send: Send
  viewer: Viewer
  page: Page
  signOut: () => Promise<void>
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const [settings, setSettings] = useState(false)
  const [busy, setBusy] = useState(false)
  const studio = studioHref(game, release, page === '#playtests')
  useEffect(() => {
    const outside = (e: Event) => {
      if (menu.current && !menu.current.contains(e.target as Node)) menu.current.open = false
    }
    function esc(e: KeyboardEvent) {
      if (menu.current?.open && e.key === 'Escape') {
        e.preventDefault()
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
          <Notifications send={send} />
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
            <a className="rail-action" aria-label="Studio panel" title="Studio panel" href={studio}>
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
              <TesterHistory send={send} personal={viewer.role === 'Tester'} game={game} />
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
                <a href={studio}>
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
  const [message, highlight] = useState(() => messageInHash(location.hash))
  const [playtest, routeToPlaytest] = useState(() => playtestInHash(location.hash))
  const [release, routeToRelease] = useState(() => releaseInHash(location.hash))
  const [playtestRoute, setPlaytestRoute] = useState(0)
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
    return !dirty.current || window.confirm('Discard unsaved changes?')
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
    highlight(undefined)
    routeToPlaytest(undefined)
    routeToRelease(undefined)
    // The queue can close a ticket and change games in the same React update.
    if (!issueNumber(savedHash.current)) remember(workspaceHash(page, id))
  }
  function selectRelease(id: string, version?: string, keepPlaytest = false) {
    chooseGame(id)
    routeToRelease(version)
    if (!keepPlaytest) {
      routeToPlaytest(undefined)
      if (!issue) remember(workspaceHash('#playtests', id) + (version ? '&release=' + version : ''))
    }
  }
  function show(id?: TicketId, force = false) {
    if (id === issue) return true
    if (!force && !confirmLeave()) return false
    const focus = playtest ? '&playtest=' + playtest : release ? '&release=' + release : ''
    const hash = typeof id === 'number' ? '#issue=' + id : workspaceHash(page, game) + focus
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
      highlight(messageInHash(location.hash))
      routeToPlaytest(playtestInHash(location.hash))
      routeToRelease(releaseInHash(location.hash))
      setPlaytestRoute((n) => n + 1)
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
  const shell = useRef<HTMLDivElement>(null)
  // Some phone keyboards only resize the visual viewport. Keep the composer
  // above them without changing the layout while the reader is zooming.
  useEffect(() => {
    const viewport = window.visualViewport
    const frame = shell.current
    if (!selected || page || !viewport || !frame) return
    const resize = () => {
      if (
        window.innerWidth <= 760 &&
        viewport.scale === 1 &&
        window.innerHeight - viewport.height > 80
      ) {
        frame.style.setProperty('--issue-height', viewport.height + 'px')
        frame.style.setProperty('--issue-offset', viewport.offsetTop + 'px')
      } else clearFrame()
    }
    function clearFrame() {
      frame?.style.removeProperty('--issue-height')
      frame?.style.removeProperty('--issue-offset')
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
      clearFrame()
    }
  }, [selected, page])
  const props = { send, viewer, members, game, markDirty, markBusy, changed: update }
  return (
    <div
      ref={shell}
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
        {...{ viewer, page, game, send, release }}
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
        ) : page === '#playtests' ? (
          <Playtests
            key={playtestRoute}
            {...{
              send,
              game,
              viewer,
              markDirty,
              markBusy,
              confirmLeave,
              setGame,
              playtest,
              release,
              selectRelease,
            }}
            open={show}
          />
        ) : page === '#testers' && viewer.role === 'Admin' ? (
          <People send={send} />
        ) : page === '#discussion' ? (
          <Discussion {...{ game, setGame, viewer, send, members, message }} />
        ) : (
          <Queue
            {...{ game, setGame, viewer, send, revision, selected, members }}
            create={() => show('new')}
            open={show}
            close={() => show()}
          >
            {(navigation) =>
              selected !== undefined && (
                <IssuePane {...props} navigation={navigation} id={selected} close={() => show()} />
              )
            }
          </Queue>
        )}
      </main>
      {issue && (page || issue === 'new') && (
        <IssueDialog {...props} id={issue} close={() => show(undefined, true)} />
      )}
    </div>
  )
}
