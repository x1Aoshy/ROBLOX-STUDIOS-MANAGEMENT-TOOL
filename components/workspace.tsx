'use client'
import { useState, useCallback, useEffect, useRef } from 'react'
import {
  Bug,
  ChartNoAxesCombined,
  Archive as ArchiveIcon,
  Users,
  MessagesSquare,
  LogOut,
  KeyRound,
  ArrowUpRight,
  Sun,
  Moon,
  ChevronDown,
  CloudOff,
  LoaderCircle,
} from 'lucide-react'
import { toast, Toaster } from 'sonner'
import {
  safeDestination,
  issueNumber,
  gameInHash,
  workspaceHash,
  workspacePage,
  type Page,
} from '@/lib/destination'
import { Brand } from './brand'
import { Entry } from './entry'
import { TesterPassword } from './tester-password'
import { Queue } from './queue'
import { People } from './people'
import { Discussion } from './discussion'
import { Insights } from './insights'
import { Archive } from './archive'
import { IssueDialog } from './issue'
import type { Send, Viewer, Person, Reply, RequestAction } from '@/lib/model'

const links = [
  ['Issues', '', Bug],
  ['Insights', '#insights', ChartNoAxesCombined],
  ['Discussion', '#discussion', MessagesSquare],
  ['Testers', '#testers', Users],
] as const
type Account = { viewer: Viewer; members: Person[] }
type Guest = { error?: string; invite?: string }
type TicketId = number | 'new'
const returnKey = 'gb-qa-return'

async function request(body: RequestAction): Promise<{ result: Reply; status: number }> {
  try {
    const res = await fetch('/api/qa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(24000),
      redirect: 'error',
    })
    const result = await res.json()
    if (res.ok || result?.error) return { result, status: res.status }
  } catch {}
  return {
    status: 0,
    result: {
      error: 'Connection interrupted. Check your connection and refresh to see the latest changes.',
    },
  }
}
function Header({
  game,
  send,
  viewer,
  page,
  dark,
  toggle,
  signOut,
}: {
  game: string
  send: Send
  viewer: Viewer
  page: Page
  dark: boolean
  toggle: () => void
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
  const mode = dark ? 'Use light mode' : 'Use dark mode'
  return (
    <header className="app-topbar">
      <div className="app-wrap app-head">
        <a href={workspaceHash('', game)} className="app-name" aria-label="GoBig Bug Panel">
          <Brand />
          Bug Panel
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
                <Icon aria-hidden size={17} />
                {label}
              </a>
            ),
          )}
        </nav>
        <div className="app-account">
          <button className="app-mode" onClick={toggle} title={mode} aria-label={mode}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <details ref={menu}>
            <summary aria-label={'Account menu for ' + viewer.username}>
              <span aria-hidden className="app-avatar">
                {viewer.username.slice(0, 2).toUpperCase()}
              </span>
              <span className="app-un">{viewer.username}</span>
              <ChevronDown size={15} />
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
        </div>
      </div>
    </header>
  )
}
function issueInHash() {
  return issueNumber(location.hash)
}
function Board({
  account,
  send,
  signOut,
  dark,
  toggle,
}: {
  account: Account
  send: Send
  signOut: () => Promise<void>
  dark: boolean
  toggle: () => void
}) {
  const { viewer, members } = account
  const [page, setPage] = useState<Page>('')
  const [issue, setIssue] = useState<TicketId>()
  const [revision, setRevision] = useState(0)
  const [game, chooseGame] = useState<string>(() => gameInHash(location.hash) ?? '')
  function setGame(value: string) {
    chooseGame(value)
    if (!issue) history.replaceState(history.state, '', workspaceHash(page, value))
  }
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    function sync() {
      const requested = workspacePage(location.hash)
      if (!issueInHash()) chooseGame(gameInHash(location.hash) ?? '')
      setPage(
        requested === '#archive' && viewer.owner
          ? '#archive'
          : requested === '#insights' && viewer.role !== 'Tester'
            ? '#insights'
            : requested === '#testers' && viewer.role === 'Admin'
              ? '#testers'
              : requested === '#discussion'
                ? '#discussion'
                : '',
      )
      setIssue(issueInHash())
    }
    const check = () => {
      setOffline(!navigator.onLine)
      if (navigator.onLine) setRevision((v) => v + 1)
    }
    const init = window.setTimeout(() => {
      sync()
      setOffline(!navigator.onLine)
    }, 0)
    const navigate = () => {
      sync()
      if (!issueInHash()) {
        window.scrollTo({ top: 0 })
        document.getElementById('main')?.focus({ preventScroll: true })
      }
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('offline', check)
    window.addEventListener('online', check)
    return () => {
      clearTimeout(init)
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('offline', check)
      window.removeEventListener('online', check)
    }
  }, [viewer.role, viewer.owner])
  function show(id?: TicketId) {
    history.replaceState(
      history.state,
      '',
      id && id !== 'new' ? '#issue=' + id : workspaceHash(page, game),
    )
    setIssue(id)
  }
  return (
    <>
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
      <Header {...{ viewer, page, game, signOut, dark, toggle, send }} />
      <main id="main" tabIndex={-1} className="app-wrap app-main">
        {offline && (
          <div role="status" className="app-offline">
            <CloudOff size={18} />
            You’re offline. Changes will need to be submitted when you reconnect.
          </div>
        )}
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
          <Queue {...{ game, setGame, viewer, send, revision }} create={() => show('new')} open={show} />
        )}
      </main>
      {issue && (
        <IssueDialog
          {...{ id: issue, send, viewer, members, game }}
          close={() => show()}
          changed={(id) => {
            setRevision((n) => n + 1)
            show(id)
          }}
        />
      )}
    </>
  )
}
export function Workspace() {
  const [account, setAccount] = useState<Account>()
  const [guest, setGuest] = useState<Guest>()
  const [dark, setDark] = useState(false)
  const generation = useRef(0)
  function toggle() {
    const next = document.documentElement.classList.toggle('dark')
    setDark(next)
    try {
      localStorage.setItem('gb-qa-mode', next ? 'dark' : 'light')
    } catch {}
  }
  function enter(viewer: Viewer, members: Person[]) {
    generation.current++
    setAccount({ viewer, members })
    setGuest(undefined)
  }
  const leave = useCallback((error?: string) => {
    generation.current++
    setAccount(undefined)
    setGuest({ error })
    history.replaceState(history.state, '', '/')
    try {
      sessionStorage.removeItem(returnKey)
    } catch {}
  }, [])
  const send = useCallback<Send>(
    async (input) => {
      const serial = generation.current
      const { result, status } = await request(input)
      if (serial !== generation.current) return { error: 'This session has changed.' }
      if (input.action === 'changePassword' && result.changed) {
        leave()
        toast.success('Password updated.', {
          description: 'Sign in with your new password.',
          duration: 7500,
        })
      }
      if (status === 401 && input.action !== 'login' && input.action !== 'activate')
        leave('Session expired. Sign in to continue.')
      return result
    },
    [leave],
  )
  useEffect(() => {
    let stale = false
    const init = window.setTimeout(async () => {
      setDark(document.documentElement.classList.contains('dark'))
      const invite = /^#invite=([a-f0-9]{64})$/.exec(location.hash)?.[1]
      const auth = new URLSearchParams(location.search).get('auth')
      const hasInvite = location.hash.startsWith('#invite')
      if (hasInvite || auth) history.replaceState(history.state, '', '/')
      if (hasInvite) {
        setGuest(
          invite
            ? { invite }
            : { error: 'Check the full invitation link or ask an admin for a new one.' },
        )
        return
      }
      const { result, status } = await request({ action: 'me' })
      if (stale) return
      try {
        const item = safeDestination(sessionStorage.getItem(returnKey))
        if (!location.hash && result.viewer && item) history.replaceState(history.state, '', item)
        if (safeDestination(location.hash) && !result.viewer)
          sessionStorage.setItem(returnKey, location.hash)
        else sessionStorage.removeItem(returnKey)
      } catch {}
      if (result.viewer) enter(result.viewer, result.members ?? [])
      else
        setGuest({
          error: auth
            ? 'Your studio sign-in could not be verified. Please start again.'
            : status === 401
              ? undefined
              : result.error,
        })
    }, 0)
    return () => {
      stale = true
      clearTimeout(init)
    }
  }, [])
  const current = account?.viewer.id
  useEffect(() => {
    if (!current) return
    let stale = false,
      busy = false
    const validate = async () => {
      if (stale || busy || document.hidden || !navigator.onLine) return
      busy = true
      const info = await send({ action: 'me' })
      if (!stale && info.viewer) {
        if (info.viewer.id !== current) location.reload()
        else setAccount({ viewer: info.viewer, members: info.members ?? [] })
      }
      busy = false
    }
    const handle = window.setInterval(validate, 60000)
    document.addEventListener('visibilitychange', validate)
    window.addEventListener('pageshow', validate)
    window.addEventListener('online', validate)
    return () => {
      stale = true
      clearInterval(handle)
      document.removeEventListener('visibilitychange', validate)
      window.removeEventListener('pageshow', validate)
      window.removeEventListener('online', validate)
    }
  }, [current, send])
  async function signOut() {
    const result = await send({ action: 'logout' })
    if (result.error) toast.error(result.error)
    else leave()
  }
  return (
    <>
      {account ? (
        <Board key={account.viewer.id} {...{ account, send, signOut, dark, toggle }} />
      ) : guest ? (
        <Entry
          {...guest}
          send={send}
          done={(viewer, members) => {
            if (guest.invite && viewer.role === 'Tester')
              toast.success('Welcome, ' + viewer.username + '!', {
                description:
                  'Your tester account is ready. Use this username and your password next time.',
                duration: 9000,
              })
            enter(viewer, members)
          }}
        />
      ) : (
        <main className="app-wait" role="status">
          <Brand />
          <span>
            <LoaderCircle size={17} /> Opening bug panel…
          </span>
        </main>
      )}
      <Toaster position="top-center" theme={dark ? 'dark' : 'light'} closeButton />
    </>
  )
}
