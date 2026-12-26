'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import { toast, Toaster } from 'sonner'
import { safeDestination } from '@/lib/destination'
import type { Send, Viewer, Person, Reply, RequestAction } from '@/lib/model'
import { Brand } from './brand'
import { Entry } from './entry'
import { ThemeToggle, useDarkMode } from './theme-toggle'
import { Board } from './board'

type Account = { viewer: Viewer; members: Person[] }
type Guest = { error?: string; invite?: string; tester?: boolean }
type Check = { result: Reply; status: number }
const returnKey = 'gb-qa-return'
const silentKey = 'gb-qa-auto'
const channelName = 'gb-qa-access'
const expired = 'You were signed out. Log in again.'
const panelOrigin =
  process.env.NODE_ENV === 'development' ? 'http://127.0.0.1:3000' : 'https://panel.gobigstudios.org'
const interrupted =
  'Connection interrupted. Check your connection and refresh to see the latest changes.'

async function request(body: RequestAction): Promise<Check> {
  try {
    const res = await fetch('/api/qa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(body.action === 'me' ? 12000 : 24000),
      redirect: 'error',
    })
    const result: Reply = await res.json()
    const serverTime = Number(res.headers.get('x-gb-time')) || Date.parse(res.headers.get('date') ?? '')
    if (result.viewer && Number.isFinite(serverTime))
      result.viewer.localDeadline = Date.now() + Date.parse(result.viewer.expires) - serverTime
    if (res.ok || result?.error) return { result, status: res.status }
  } catch {}
  return { status: 0, result: { error: interrupted } }
}
function broadcast(event: 'enter' | 'leave') {
  try {
    const channel = new BroadcastChannel(channelName)
    channel.postMessage(event)
    channel.close()
  } catch {}
}
async function openStudioIfActive() {
  // No credentials are copied across domains. The only reply to this
  // credentialed request is a boolean, followed by our normal handoff.
  try {
    if (Date.now() - Number(sessionStorage.getItem(silentKey)) < 20000) return false
  } catch {}
  try {
    const res = await fetch(panelOrigin + '/api/dashboard/session', {
      credentials: 'include',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
      referrerPolicy: 'no-referrer',
    })
    if (!res.ok) return 'unknown'
    return (await res.json())?.active === true
  } catch {
    return 'unknown'
  }
}
function restoreDestination(authenticated: boolean) {
  try {
    const saved = safeDestination(sessionStorage.getItem(returnKey))
    if (authenticated) {
      if (!location.hash && saved) history.replaceState(history.state, '', saved)
      sessionStorage.removeItem(returnKey)
      sessionStorage.removeItem(silentKey)
    } else if (safeDestination(location.hash)) {
      sessionStorage.setItem(returnKey, location.hash)
    }
  } catch {}
}
export function Workspace() {
  const [account, setAccount] = useState<Account>()
  const [guest, setGuest] = useState<Guest>()
  const [locked, setLocked] = useState<'checking' | 'retry'>()
  const [connectionLost, setConnectionLost] = useState(false)
  const dark = useDarkMode()
  const generation = useRef(0)
  const identity = useRef<Viewer | undefined>(undefined)
  const pending = useRef<Promise<void> | undefined>(undefined)
  const signingOut = useRef(false)
  const choosingTester = useRef(false)
  const enter = useCallback((viewer: Viewer, members: Person[], signal: boolean) => {
    if (
      !identity.current ||
      identity.current.id !== viewer.id ||
      identity.current.role !== viewer.role ||
      identity.current.owner !== viewer.owner
    )
      generation.current++
    choosingTester.current = false
    identity.current = viewer
    restoreDestination(true)
    setConnectionLost(false)
    setAccount({ viewer, members })
    setGuest(undefined)
    setLocked(undefined)
    if (signal) broadcast('enter')
  }, [])
  const leave = useCallback((details: Guest, explicit = false) => {
    generation.current++
    identity.current = undefined
    pending.current = undefined
    setAccount(undefined)
    choosingTester.current = !!details.tester
    setGuest(details)
    setLocked(undefined)
    setConnectionLost(false)
    if (explicit) {
      history.replaceState(history.state, '', '/')
      try {
        sessionStorage.removeItem(returnKey)
      } catch {}
    } else restoreDestination(false)
  }, [])
  const check = useCallback(
    (reason: 'start' | 'retry' | 'poll' | 'alarm' | 'rejected' | 'change' | 'logout' = 'poll') => {
      if (signingOut.current) return
      const isStart = reason === 'start'
      const params = new URLSearchParams(location.search)
      const auth = params.get('auth')
      const tester = params.get('tester') === '1'
      if (isStart && location.hash.startsWith('#invite')) {
        const invite = /^#invite=([a-f0-9]{64})$/.exec(location.hash)?.[1]
        history.replaceState(history.state, '', '/')
        setGuest(
          invite
            ? { invite }
            : { error: 'Check the full invitation link or ask an admin for a new one.', tester: true },
        )
        return
      }
      const version = generation.current
      if (reason === 'retry' || reason === 'alarm') setLocked('checking')
      if (pending.current && reason !== 'change' && reason !== 'logout' && reason !== 'rejected')
        return pending.current
      const task = request({ action: 'me' })
        .then(async ({ result, status }) => {
          const stale = () => generation.current !== version || pending.current !== task
          if (stale()) return
          const last = identity.current
          if (result.viewer) {
            if (auth || tester)
              history.replaceState(history.state, '', '/' + safeDestination(location.hash))
            enter(result.viewer, result.members ?? [], isStart)
            return
          }
          if (status !== 401) {
            if (
              !last ||
              reason === 'alarm' ||
              reason === 'retry' ||
              Date.now() >= (last.localDeadline ?? Date.parse(last.expires))
            )
              setLocked('retry')
            else setConnectionLost(true)
            return
          }
          const prior = result.prior
          const intentional = prior === 'out' || prior === 'tester-out' || reason === 'logout'
          const local = tester || prior === 'tester' || prior === 'tester-out' || last?.role === 'Tester'
          const lost = !intentional && Boolean(last || prior === 'staff' || prior === 'tester')
          // A studio sign-in in a different tab may have completed while the
          // entry page was open. Do not take over a tester's form on focus.
          const returning = reason === 'change' && !last
          if (!auth && !intentional && !local && !choosingTester.current) {
            const active = await openStudioIfActive()
            if (stale() || choosingTester.current) return
            if (active === 'unknown' && lost && !returning) {
              setLocked('retry')
              return
            }
            if (active === true) {
              const target = safeDestination(location.hash)
              try {
                sessionStorage.setItem(silentKey, String(Date.now()))
              } catch {}
              location.replace('/auth/start' + (target ? '?target=' + encodeURIComponent(target) : ''))
              return
            }
          }
          if (returning) return
          if (auth || tester)
            history.replaceState(history.state, '', '/' + safeDestination(location.hash))
          leave(
            {
              tester: local,
              error:
                auth === 'failed'
                  ? 'Could not verify studio access. Try signing in again.'
                  : lost || auth === 'expired'
                    ? expired
                    : undefined,
            },
            intentional && !isStart,
          )
        })
        .finally(() => {
          if (pending.current === task) pending.current = undefined
        })
      pending.current = task
      return task
    },
    [enter, leave],
  )
  const send = useCallback<Send>(
    async (input) => {
      const serial = generation.current
      const { result, status } = await request(input)
      if (serial !== generation.current) return { error: 'This session changed. Refresh and try again.' }
      if (input.action === 'changePassword' && result.changed) {
        leave({ tester: true }, true)
        broadcast('leave')
        toast.success('Password updated.', {
          description: 'Sign in with your new password.',
          duration: 7500,
        })
      }
      if (status === 401 && input.action !== 'login' && input.action !== 'activate') {
        // A late reply can belong to an older cookie. Verify the current one.
        // Never repeat mutations in response to a 401.
        await check('rejected')
        if (identity.current) return { error: 'Access changed. Refresh to check the latest state.' }
      }
      return result
    },
    [check, leave],
  )
  useEffect(() => {
    const timer = window.setTimeout(() => void check('start'), 0)
    return () => {
      clearTimeout(timer)
      pending.current = undefined
    }
  }, [check])
  const viewer = account?.viewer
  const deadline = viewer?.localDeadline ?? Date.parse(viewer?.expires ?? '')
  useEffect(() => {
    if (guest?.invite) return
    const validate = () => {
      if (!document.hidden && !signingOut.current) {
        if (locked === 'retry') void check('retry')
        else if (viewer) void check(Date.now() >= deadline ? 'alarm' : 'poll')
        else if (guest) void check('change')
      }
    }
    const interval =
      viewer || locked === 'retry'
        ? setInterval(validate, connectionLost || locked === 'retry' ? 15000 : 60000)
        : undefined
    const alarm =
      viewer && !locked && Number.isFinite(deadline)
        ? setTimeout(() => void check('alarm'), Math.max(0, deadline - Date.now()))
        : undefined
    let channel: BroadcastChannel | undefined
    try {
      channel = new BroadcastChannel(channelName)
      channel.onmessage = (e) => {
        if (e.data === 'enter' || e.data === 'leave')
          void check(e.data === 'leave' ? 'logout' : 'change')
      }
    } catch {}
    document.addEventListener('visibilitychange', validate)
    window.addEventListener('pageshow', validate)
    window.addEventListener('online', validate)
    return () => {
      clearInterval(interval)
      clearTimeout(alarm)
      channel?.close()
      document.removeEventListener('visibilitychange', validate)
      window.removeEventListener('pageshow', validate)
      window.removeEventListener('online', validate)
    }
  }, [viewer, deadline, guest, locked, connectionLost, check])
  async function signOut() {
    if (signingOut.current) return
    signingOut.current = true
    generation.current++
    pending.current = undefined
    const { result } = await request({ action: 'logout' })
    signingOut.current = false
    if (result.error) toast.error(result.error)
    else {
      leave({ tester: viewer?.role === 'Tester' }, true)
      broadcast('leave')
    }
  }
  return (
    <>
      {locked === 'retry' ? (
        <main className="app-wait qa-retry" role="alert">
          <Brand />
          <h1>Can’t reach the bug panel</h1>
          <p>Check your connection. Your session will be checked again automatically.</p>
          <button onClick={() => void check('retry')}>
            <RefreshCw size={16} />
            Try again
          </button>
          <button
            className="qa-alternative"
            onClick={() => leave({ tester: viewer?.role === 'Tester' })}
          >
            Show sign-in options
          </button>
          <footer>
            <ThemeToggle />
          </footer>
        </main>
      ) : !locked && account ? (
        <>
          {connectionLost && (
            <div className="qa-reconnect" role="status">
              Connection interrupted. Reconnecting… <button onClick={() => void check()}>Retry</button>
            </div>
          )}
          <Board
            key={account.viewer.id + ':' + account.viewer.role + ':' + !!account.viewer.owner}
            {...{ account, send, signOut }}
          />
        </>
      ) : !locked && guest ? (
        <Entry
          {...guest}
          onTesterSelection={(selected) => {
            choosingTester.current = selected
          }}
          send={send}
          done={(viewer, members) => {
            if (guest.invite && viewer.role === 'Tester')
              toast.success('Welcome, ' + viewer.username + '!', {
                description:
                  'Your tester account is ready. Use this username and your password next time.',
                duration: 9000,
              })
            enter(viewer, members, true)
          }}
        />
      ) : (
        <main className="app-wait" role="status">
          <Brand />
          <span>
            <LoaderCircle size={17} />
            Opening bug panel…
          </span>
        </main>
      )}
      <Toaster
        position="top-center"
        mobileOffset={{ top: 'calc(64px + env(safe-area-inset-top))', left: 16, right: 16 }}
        theme={dark ? 'dark' : 'light'}
        closeButton
      />
    </>
  )
}
