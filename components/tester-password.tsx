import { useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { KeyRound, X } from 'lucide-react'
import type { Send } from '@/lib/model'
import { PasswordField } from './entry'

type Props = { username: string; send: Send; close: () => void }

export function TesterPassword({ username, send, close }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const currentPassword = String(data.get('currentPassword'))
    const password = String(data.get('password'))
    const problem =
      password.trim().length < 12
        ? 'Use at least 12 characters, excluding spaces at the beginning and end.'
        : password === currentPassword
          ? 'Choose a different password.'
          : password !== data.get('confirm')
            ? 'Passwords must match.'
            : ''
    if (problem) {
      setError(problem)
      const name = problem === 'Passwords must match.' ? 'confirm' : 'password'
      const input = form.elements.namedItem(name) as HTMLInputElement
      input.focus()
      return
    }
    setBusy(true)
    setError('')
    const result = await send({ action: 'changePassword', currentPassword, password })
    if (!result.changed) {
      setBusy(false)
      setError(result.error || 'Please try again.')
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="qp-shade" />
        <Dialog.Content
          className="qa-people qp-dialog qp-password"
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <Dialog.Close className="qp-close" disabled={busy} aria-label="Close">
            <X size={18} aria-hidden />
          </Dialog.Close>
          <div className="qp-symbol">
            <KeyRound size={22} aria-hidden />
          </div>
          <Dialog.Title>Change password</Dialog.Title>
          <Dialog.Description>
            Updating your password will sign <strong>{username}</strong> out of the bug panel on all
            devices.
          </Dialog.Description>
          <form
            onSubmit={submit}
            aria-busy={busy}
            onInput={() => {
              if (error) setError('')
            }}
          >
            <input
              hidden
              name="username"
              type="text"
              value={username}
              readOnly
              autoComplete="username"
            />
            <PasswordField current activating={false} busy={busy} />
            <PasswordField activating busy={busy} />
            <small id="entry-requirements">Use 12–128 characters.</small>
            <PasswordField activating confirm busy={busy} />
            {error && (
              <p role="alert" className="qp-warning">
                {error}
              </p>
            )}
            <div className="qp-buttons">
              <Dialog.Close type="button" disabled={busy}>
                Cancel
              </Dialog.Close>
              <button type="submit" className="qp-primary" disabled={busy}>
                {busy ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
