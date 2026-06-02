"use client"

import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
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

  if (!isOpen) return null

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

      // 2. Sync password to users custom table
      const { error: dbError } = await supabase
        .from('users')
        .update({ password: p })
        .eq('id', currentUser.id)

      if (dbError) {
        console.error("Failed to sync password to custom DB table:", dbError)
        toast.error("Database sync failed, but credentials saved in Auth.", { id: toastId })
      } else {
        toast.success("Backup password configured successfully!", { id: toastId })
      }

      setIsLoading(false)
      setIsOpen(false)
      onPasswordSet(p)
    } catch (err: any) {
      setIsLoading(false)
      toast.error(err.message || "Failed to save backup password", { id: toastId })
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ type: "spring", damping: 25, stiffness: 220 }}
            className="relative w-full max-w-[400px] overflow-hidden bg-card/95 backdrop-blur-md border border-border/80 rounded-2xl shadow-2xl p-6"
          >
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="bg-[#b8956a]/15 text-[#b8956a] h-12 w-12 rounded-full flex items-center justify-center animate-pulse">
                <KeyRound className="w-5 h-5" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-bold tracking-tight text-foreground">Configure Backup Credentials</h2>
                <p className="text-xs text-muted-foreground leading-relaxed max-w-[280px]">
                  Please set a backup password. This allows you to log in with your username (`{currentUser.username}`) if Discord authentication is ever down.
                </p>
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
                      className="bg-background border-border text-foreground h-10 rounded-xl pr-10 text-sm placeholder:text-muted-foreground/30"
                      placeholder="Enter a secure password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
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
                    className="bg-background border-border text-foreground h-10 rounded-xl text-sm placeholder:text-muted-foreground/30"
                    placeholder="Repeat password"
                  />
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-11 bg-[#b8956a] hover:bg-[#b8956a]/90 text-zinc-950 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow shadow-[#b8956a]/15 transition-all duration-200 hover:-translate-y-0.5"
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
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
