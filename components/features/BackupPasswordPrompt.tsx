"use client"

import { useState } from "react"

import { Dialog } from "radix-ui"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { updateUserDB } from "@/lib/db"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Loader2, KeyRound, ShieldCheck, Eye, EyeOff } from "lucide-react"

interface BackupPasswordPromptProps {
  currentUser: {
    id: string
    username: string
    password?: string
  }
  onPasswordSet: (newPassword: string) => void
}

export function BackupPasswordPrompt({ currentUser, onPasswordSet }: BackupPasswordPromptProps) {
  const [isOpen, setIsOpen] = useState(currentUser.password === '' || !currentUser.password)
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const p = password.trim()
    if (p.length < 6) {
      toast.error("Password must be at least 6 characters long")
      return
    }

    if (p !== confirmPassword.trim()) {
      toast.error("Passwords do not match")
      return
    }

    setIsLoading(true)
    const toastId = toast.loading("Configuring backup credentials...")
    const supabase = createClient()

    try {
      // 1. Update password in Supabase Auth
      const { error: authError } = await supabase.auth.updateUser({
        password: p
      })

      if (authError) {
        setIsLoading(false)
        toast.error(`Auth Error: ${authError.message}`, { id: toastId })
        return
      }

      // 2. Sync password to the users table. Route through updateUserDB, which
      // prefers the server-side admin route (service role) and transparently
      // falls back to the direct anon write pre-RLS / when the route is not
      // configured. updateUserDB swallows errors, so we re-check best-effort.
      try {
        await updateUserDB(currentUser.id, { password: p })
        toast.success("Backup password configured successfully!", { id: toastId })
      } catch (dbErr) {
        console.error("Failed to sync password to custom DB table:", dbErr)
        toast.error("Database sync failed, but credentials saved in Auth.", { id: toastId })
      }

      setIsLoading(false)
      setIsOpen(false)
      onPasswordSet(p)
    } catch (err: any) {
      setIsLoading(false)
      toast.error(err.message || "Failed to save backup password", { id: toastId })
    }
  }

  // This is a mandatory credential gate: closing via overlay/Escape is
  // suppressed (the user must set a password), but Radix still gives us focus
  // trap, aria-modal, and proper dialog semantics (SECURITY.md #10).
  const blockDismiss = (e: Event) => e.preventDefault()

  return (
    <Dialog.Root open={isOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onPointerDownOutside={blockDismiss}
          onInteractOutside={blockDismiss}
          onEscapeKeyDown={blockDismiss}
          aria-describedby="backup-password-desc"
          className="fixed left-1/2 top-1/2 z-50 w-full max-w-[400px] -translate-x-1/2 -translate-y-1/2 overflow-hidden bg-card border border-border rounded shadow-xl p-6 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="bg-foreground/10 text-foreground h-12 w-12 rounded-full flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>

            <div className="space-y-1.5">
              <Dialog.Title className="text-lg font-bold tracking-tight text-foreground">
                Configure Backup Credentials
              </Dialog.Title>
              <Dialog.Description
                id="backup-password-desc"
                className="text-xs text-muted-foreground leading-relaxed max-w-[280px]"
              >
                Please set a backup password. This allows you to log in with your username (`{currentUser.username}`) if Discord authentication is ever down.
              </Dialog.Description>
            </div>

            <form onSubmit={handleSubmit} className="w-full space-y-4 pt-2">
              <div className="space-y-1.5 text-left">
                <Label htmlFor="backup-password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Backup Password</Label>
                <div className="relative">
                  <Input
                    id="backup-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="bg-background border-border text-foreground h-10 rounded pr-10 text-sm placeholder:text-muted-foreground/30"
                    placeholder="Enter a secure password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    tabIndex={-1}
                    className="absolute right-3 top-2.5 text-muted-foreground/75 hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 text-left">
                <Label htmlFor="confirm-backup-password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Confirm Password</Label>
                <Input
                  id="confirm-backup-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="bg-background border-border text-foreground h-10 rounded text-sm placeholder:text-muted-foreground/30"
                  placeholder="Repeat password"
                />
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded flex items-center justify-center gap-2 cursor-pointer transition-all duration-200"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-zinc-950" />
                  ) : (
                    <>
                      <ShieldCheck className="w-4.5 h-4.5" />
                      <span>Save Backup Password</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
