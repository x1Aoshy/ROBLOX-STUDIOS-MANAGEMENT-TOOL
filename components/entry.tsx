'use client'

import { useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  Gamepad2,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  UsersRound,
} from 'lucide-react'
import type { Person, Send, Viewer } from '@/lib/model'
import { ThemeToggle } from '@/components/theme-toggle'
import { gameInHash, issueNumber, safeDestination } from '@/lib/destination'
import { Brand } from './brand'

type Props = {
  send: Send
  error?: string
  invite?: string
  tester?: boolean
  onTesterSelection: (selected: boolean) => void
  done: (viewer: Viewer, members: Person[]) => void
}

function BugPoster() {
  return (
    <svg className="entry-poster" aria-hidden="true" viewBox="0 0 600 535" fill="none">
      <g transform="rotate(-6 300 280)" strokeLinejoin="round" strokeLinecap="round">
        <g stroke="currentColor" strokeWidth="9">
          {/* Folded wings and antennae */}
          <path
            fill="#ffaaa0"
            d="M216 212C95 223 71 107 119 104c43-3 86 62 97 108Zm164 3c90-111 156-113 149-67-5 34-55 73-149 67Z"
          />
          <path d="M183 196q-47-24-59-59m289 60q54-13 83-49" strokeWidth="6" />
          <path d="M252 105Q240 43 195 30m157 69q19-67 68-57" />
          <g fill="currentColor">
            <circle cx="190" cy="29" r="12" />
            <circle cx="426" cy="43" r="12" />
            <path d="M170 234c-9-96 41-159 127-159 95 0 137 91 125 165Z" />
          </g>
        </g>
        {/* A narrow lid stays visible when the mascot looks away. */}
        <path d="M204 147q38-22 74 5m43-2q36-21 73 4" stroke="#fffaf0" strokeWidth="10" />
        <g className="entry-eyes">
          <g fill="#fffaf0" stroke="currentColor" strokeWidth="9">
            <ellipse cx="244" cy="140" rx="55" ry="73" transform="rotate(-9 244 140)" />
            <ellipse cx="354" cy="141" rx="55" ry="73" transform="rotate(13 354 141)" />
          </g>
          <g className="entry-pupils" fill="currentColor">
            {[266, 375].map((cx) => (
              <g key={cx}>
                <ellipse cx={cx} cy="151" rx="24" ry="38" />
                <ellipse cx={cx - 7} cy="135" rx="8" ry="10" fill="#fffaf0" />
                <circle cx={cx + 5} cy="149" r="4" fill="#fffaf0" />
              </g>
            ))}
          </g>
        </g>
        {/* Ink extrusion behind hand-set lettering. */}
        <g
          textAnchor="middle"
          className="entry-lettering"
          stroke="currentColor"
          strokeWidth="12"
          paintOrder="stroke"
        >
          {[10, 0].map((offset) => (
            <g
              key={offset}
              transform={'translate(0 ' + offset + ')'}
              fill={offset ? 'currentColor' : '#fffaf0'}
            >
              <text x="298" y="330" textLength="390" lengthAdjust="spacingAndGlyphs">
                BUG
              </text>
              <text x="298" y="466" textLength="537" lengthAdjust="spacingAndGlyphs">
                PANEL
              </text>
            </g>
          ))}
        </g>
        {[0, 1].map((flip) => (
          <g
            key={flip}
            transform={flip ? 'translate(600 0) scale(-1 1)' : undefined}
            stroke="currentColor"
            strokeWidth="8"
          >
            <path
              fill="#fffaf0"
              d="M127 213c3-26 23-38 49-33 27 4 42 19 34 49-3 13-16 14-23 4-4 15-21 15-27 4-9 11-23 3-21-9-8 0-14-6-12-15Z"
            />
            <path d="M161 236q-2-11 2-20m24 17q2-8-1-16m-47 11 2-12" strokeWidth="6" />
          </g>
        ))}
        <g fill="#ffed99">
          <path d="M75 209q3 38 32 40-31 5-34 42-5-36-33-42 27-4 35-40Z" />
          <path d="M535 260q5 23 24 26-21 6-24 30-4-25-25-30 20-4 25-26Z" />
          <path d="M480 67q3 17 17 19-15 4-18 20-2-16-17-20 15-4 18-19Z" />
        </g>
        <path
          d="M74 150 42 138m43-10L65 99m455 106 35-13m-29 32 37 4"
          stroke="#fffaf0"
          strokeWidth="8"
        />
        <path d="M140 499Q267 482 461 499q-114-1-186 13" stroke="#ffed99" strokeWidth="9" />
      </g>
    </svg>
  )
}

export function PasswordField({
  current = false,
  confirm = false,
  activating,
  busy,
}: {
  current?: boolean
  confirm?: boolean
  activating: boolean
  busy: boolean
}) {
  const [shown, setShown] = useState(false)
  const id = current ? 'entry-current' : confirm ? 'entry-confirm' : 'entry-password'
  const label = current
    ? 'Current password'
    : confirm
      ? 'Confirm password'
      : activating
        ? 'New password'
        : 'Password'
  return (
    <div className="entry-field">
      <label htmlFor={id}>{label}</label>
      <div className="entry-password">
        <input
          id={id}
          name={current ? 'currentPassword' : confirm ? 'confirm' : 'password'}
          type={shown ? 'text' : 'password'}
          autoComplete={activating ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={12}
          maxLength={128}
          disabled={busy}
          aria-describedby={activating ? 'entry-requirements' : undefined}
          onInput={(e) => e.currentTarget.setCustomValidity('')}
        />
        <button
          type="button"
          disabled={busy}
          aria-label={(shown ? 'Hide ' : 'Show ') + label.toLowerCase()}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
        </button>
      </div>
    </div>
  )
}

function subscribeToDestination(change: () => void) {
  window.addEventListener('hashchange', change)
  window.addEventListener('pageshow', change)
  return () => {
    window.removeEventListener('hashchange', change)
    window.removeEventListener('pageshow', change)
  }
}

function studioPath(hash: string, zoho = false) {
  const target = safeDestination(hash)
  const params = new URLSearchParams()
  const issue = issueNumber(target)
  const game = gameInHash(target)
  if (issue) params.set('issue', String(issue))
  else if (game && target === '#game=' + game) params.set('game', game)
  else if (target) params.set('target', target)
  if (zoho) params.set('method', 'zoho')
  return '/auth/start' + (params.size ? '?' + params.toString() : '')
}

function StudioOptions() {
  const hash = useSyncExternalStore(
    subscribeToDestination,
    () => window.location.hash,
    () => '',
  )
  return (
    <div className="entry-options">
      <a href={studioPath(hash, true)} className="entry-option">
        <span className="entry-symbol entry-zoho" aria-hidden="true">
          <svg width="37" height="23" viewBox="0 0 47 26" fill="none">
            {['#d9433e', '#19844b', '#216ac4', '#e4ae16'].map((color, i) => (
              <rect
                key={color}
                x={2 + i * 11}
                y={i === 0 ? 7 : 4}
                width="10"
                height="15"
                rx="2.5"
                stroke={color}
                strokeWidth="2.5"
                transform={'rotate(' + [-13, 10, -8, 0][i] + ' ' + (7 + i * 11) + ' 13)'}
              />
            ))}
          </svg>
        </span>
        <span>
          <strong>Continue with Zoho</strong>
          <small>Sign in directly with your studio account.</small>
        </span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </a>
      <a href={studioPath(hash)} className="entry-option">
        <span className="entry-symbol">
          <KeyRound size={21} aria-hidden="true" />
        </span>
        <span>
          <strong>Sign in with a password</strong>
          <small>Use your username or email in the GoBig panel.</small>
        </span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </a>
    </div>
  )
}

function Credentials({ send, invite, done, error, tester = false, onTesterSelection }: Props) {
  const [testing, setTesting] = useState(tester)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [dismissed, setDismissed] = useState<string>()
  const alert = useRef<HTMLParagraphElement>(null)
  const activating = !!invite
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password'))
    if (activating && password.trim().length < 12) {
      const field = form.elements.namedItem('password') as HTMLInputElement
      field.setCustomValidity('Use at least 12 characters, excluding spaces at the beginning and end.')
      field.reportValidity()
      return
    }
    if (activating && password !== fields.get('confirm')) {
      const confirm = form.elements.namedItem('confirm') as HTMLInputElement
      confirm.setCustomValidity('Passwords must match.')
      confirm.reportValidity()
      return
    }
    setMessage('')
    setDismissed(error)
    setBusy(true)
    try {
      const reply = await send(
        invite
          ? { action: 'activate', code: invite, password }
          : { action: 'login', username: String(fields.get('username')).trim(), password },
      )
      if (reply.viewer && !reply.error) {
        form.reset()
        done(reply.viewer, reply.members ?? [])
        return
      }
      setMessage(reply.error || 'Sign-in could not be completed. Please try again.')
    } catch {
      setMessage('Could not reach the studio. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
    requestAnimationFrame(() => alert.current?.focus())
  }
  const problem = message || (dismissed !== error ? error : '')
  const signedOut = problem === 'You were signed out. Log in again.'
  function choose(value: boolean) {
    if (value === testing || busy) return
    onTesterSelection(value)
    setTesting(value)
    setMessage('')
    setDismissed(error)
  }
  return (
    <section className="entry-auth" aria-labelledby="entry-title">
      <div className="entry-sheet">
        <h2 id="entry-title">{activating ? 'Activate tester account' : 'Sign in'}</h2>
        {activating ? (
          <p className="entry-description" id="entry-requirements">
            Choose a password with 12–128 characters to accept your invitation.
          </p>
        ) : (
          <div role="group" aria-label="Account type" className="entry-roles">
            <button type="button" aria-pressed={!testing} disabled={busy} onClick={() => choose(false)}>
              <UsersRound size={17} aria-hidden="true" />
              Studio team
            </button>
            <button type="button" aria-pressed={testing} disabled={busy} onClick={() => choose(true)}>
              <Gamepad2 size={18} aria-hidden="true" />
              Tester
            </button>
          </div>
        )}
        {problem && (
          <p className="entry-error" role={signedOut ? 'status' : 'alert'} tabIndex={-1} ref={alert}>
            {problem}
          </p>
        )}
        {!activating && !testing ? (
          <StudioOptions />
        ) : (
          <>
            <form
              method="post"
              aria-busy={busy}
              onSubmit={submit}
              onInput={(e) => {
                if (activating)
                  (e.currentTarget.elements.namedItem('confirm') as HTMLInputElement).setCustomValidity(
                    '',
                  )
              }}
            >
              {!activating && (
                <div className="entry-field">
                  <label htmlFor="entry-username">Username</label>
                  <input
                    id="entry-username"
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    disabled={busy}
                    minLength={2}
                    maxLength={32}
                    pattern="[A-Za-z0-9._\x2d]{2,32}"
                    title="Use 2–32 letters, numbers, periods, underscores or hyphens."
                  />
                </div>
              )}
              <PasswordField activating={activating} busy={busy} />
              {activating && <PasswordField activating confirm busy={busy} />}
              <button className="entry-cta entry-submit" disabled={busy}>
                {busy ? (
                  <>
                    <LoaderCircle aria-hidden="true" size={20} />
                    {activating ? 'Activating…' : 'Signing in…'}
                  </>
                ) : (
                  <>
                    {activating ? 'Activate account' : 'Sign in as tester'}
                    <ArrowRight size={19} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
            <p className="entry-invite">
              <LockKeyhole size={15} aria-hidden="true" />
              {activating
                ? 'If your invite has expired, ask an admin for a new link.'
                : 'Need an account or a password reset? Ask a studio admin for an invitation.'}
            </p>
          </>
        )}
      </div>
    </section>
  )
}

export function Entry(props: Props) {
  return (
    <div className="entry">
      <header className="entry-cover">
        <a href="https://gobigstudios.org" className="entry-brand">
          <Brand inverse /> GoBig Studios
        </a>
        <svg
          className="entry-flight"
          viewBox="0 0 580 760"
          preserveAspectRatio="none"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
        >
          <path
            d="M606 89C501 48 395 82 410 127C427 177 503 91 411 100C310 110 267 193 267 193M-26 586C29 683 166 688 168 629C170 578 75 637 169 666Q358 709 396 812"
            strokeDasharray="5 9"
            strokeWidth="2.5"
          />
        </svg>
        <h1>
          <span>Bug Panel</span>
          <BugPoster />
        </h1>
      </header>
      <div className="entry-main">
        <main className="entry-content">
          <Credentials key={props.invite ? 'activate' : props.tester ? 'tester' : 'staff'} {...props} />
        </main>
        <footer className="entry-foot">
          <a href="https://gobigstudios.org">
            GoBig Studios <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <ThemeToggle />
        </footer>
      </div>
    </div>
  )
}
