"use client"

import { useState, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, ShieldAlert, Lock, Check, Eye, EyeOff, ArrowLeft } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { roleHome, syncRoleMetadata, resolveProfile } from "@/lib/supabase/sync-role"
import { AppVersionFooter } from "@/components/AppVersionFooter"

const DEFAULT_PASSWORDS = ["1234", "123456", "ZeroDown2024!"]

// Legacy default password "1234" predates Supabase Auth's 6-char minimum,
// so those accounts were provisioned in Auth as "123456"
const toAuthPassword = (p: string) => (p === "1234" ? "123456" : p)

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const errorParam = searchParams.get("error")

  const [isLoading, setIsLoading] = useState(false)
  const [isDiscordLoading, setIsDiscordLoading] = useState(false)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Security Force-Update states
  const [showPasswordChange, setShowPasswordChange] = useState(false)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [pendingUser, setPendingUser] = useState<any>(null)

  const failLogin = (message: string, toastId?: string | number) => {
    setIsLoading(false)
    setFormError(message)
    if (toastId !== undefined) toast.error(message, { id: toastId })
    else toast.error(message)
  }

  const enterHub = (role: string | undefined, name: string, toastId: string | number) => {
    toast.success(`Welcome back, ${name}!`, { id: toastId })
    setTimeout(() => router.push(roleHome(role)), 600)
  }

  const requirePasswordReset = (authUser: any, dbUser: any, toastId: string | number) => {
    toast.success("Credentials accepted. Password update required.", { id: toastId })
    setIsLoading(false)
    setPendingUser({ authUser, dbUser })
    setShowPasswordChange(true)
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setIsLoading(true)
    const toastId = toast.loading("Authenticating...")

    const supabase = createClient()
    const cleanUsername = username.trim()
    const cleanPassword = password.trim()
    const syntheticEmail = `${cleanUsername.toLowerCase()}@gmail.com`
    const isDefault = DEFAULT_PASSWORDS.includes(cleanPassword)

    try {
      // 1. Auth-first: migrated users (the common case) never touch the legacy
      // plaintext credential table
      let { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: syntheticEmail,
        password: cleanPassword,
      })
      if ((authError || !authData?.user) && cleanPassword === "1234") {
        ;({ data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: syntheticEmail,
          password: toAuthPassword(cleanPassword),
        }))
      }

      if (authData?.user && !authError) {
        // Prefer the profile row over user_metadata (metadata is client-writable).
        // Staged lookup: the old .or().maybeSingle() errored out (null) when an
        // account had duplicate rows, routing users to the wrong dashboard.
        const profile = await resolveProfile(supabase, authData.user)

        const meta = authData.user.user_metadata || {}
        const role = profile?.role || meta.role || "Developer"
        const name = profile?.username || meta.username || cleanUsername
        const dbUser = profile || { id: meta.custom_id, username: name, role }

        // The profile row is the source of truth, but proxy.ts routes by auth
        // metadata. Align them BEFORE redirecting or the middleware bounces the
        // user to the wrong dashboard ("logs in then gets kicked out").
        await syncRoleMetadata(supabase, authData.user, profile)

        const needsReset = isDefault || profile?.is_first_login === true || meta.is_first_login === true
        if (needsReset) {
          requirePasswordReset(authData.user, dbUser, toastId)
          return
        }
        enterHub(role, name, toastId)
        return
      }

      // A confirmed-pending account would also fail the legacy fallback below
      // with a misleading "invalid credentials" — surface the real cause here.
      if (authError?.code === "email_not_confirmed") {
        failLogin("Account pending email verification", toastId)
        return
      }

      // 2. Legacy fallback: users not yet migrated to Supabase Auth.
      // Primary path: verify the plaintext credential on the SERVER
      // (/api/auth/legacy-login) so the password column never reaches the
      // browser (SECURITY.md #1). If the route is not configured yet (503
      // not_configured), fall back to the original client-side query so we
      // don't break logins until the operator sets SUPABASE_SERVICE_ROLE_KEY.
      let dbUser: any = null
      try {
        const res = await fetch("/api/auth/legacy-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: cleanUsername, password: cleanPassword }),
        })
        if (res.status === 503) {
          // not_configured -> legacy client-side fallback (SECURITY DEBT:
          // reads the plaintext column from the browser; removed once the
          // service key is set + RLS is applied).
          const { data: legacyUser } = await supabase
            .from("users")
            .select("*")
            .ilike("username", cleanUsername)
            .eq("password", cleanPassword)
            .maybeSingle()
          dbUser = legacyUser || null
        } else if (res.ok) {
          const json = await res.json().catch(() => null)
          dbUser = json?.user || null
        } else {
          dbUser = null
        }
      } catch {
        dbUser = null
      }

      if (!dbUser) {
        failLogin("Invalid username or password", toastId)
        return
      }

      const authPassword = toAuthPassword(cleanPassword)
      // Auth normalizes emails to lowercase on signUp; match it so a
      // mixed-case dbUser.email can't miss the account it created.
      const targetEmail = (dbUser.email || syntheticEmail).toLowerCase()
      let userAuthData: any = null

      if (!dbUser.auth_id) {
        // Migrate: register the legacy user in Supabase Auth
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: targetEmail,
          password: authPassword,
          options: {
            data: { role: dbUser.role, username: dbUser.username, custom_id: dbUser.id },
          },
        })

        if (signUpError) {
          if (signUpError.message.includes("already registered") || signUpError.code === "email_exists") {
            const { data: linkAuth, error: linkError } = await supabase.auth.signInWithPassword({
              email: targetEmail,
              password: authPassword,
            })
            if (linkError || !linkAuth.user) {
              failLogin("Authentication failed. Please verify credentials.", toastId)
              return
            }
            await supabase.from("users").update({ auth_id: linkAuth.user.id }).eq("id", dbUser.id)
            dbUser.auth_id = linkAuth.user.id
            userAuthData = linkAuth.user
          } else {
            failLogin(`Auth Error: ${signUpError.message}`, toastId)
            return
          }
        } else if (signUpData.user) {
          await supabase.from("users").update({ auth_id: signUpData.user.id }).eq("id", dbUser.id)
          dbUser.auth_id = signUpData.user.id
          userAuthData = signUpData.user

          if (!signUpData.session) {
            const { data: sessionAuth, error: sessionError } = await supabase.auth.signInWithPassword({
              email: targetEmail,
              password: authPassword,
            })
            if (sessionError) {
              failLogin("Account created, but pending verification.", toastId)
              return
            }
            userAuthData = sessionAuth.user
          }
        }
      } else {
        // Migrated user, but auth-first missed: their Auth email is the real
        // one stored on the profile (Discord callback / legacy migration), not
        // the synthetic `${username}@gmail.com`. Retry against targetEmail
        // before declaring failure.
        let { data: linkedAuth, error: linkedError } = await supabase.auth.signInWithPassword({
          email: targetEmail,
          password: authPassword,
        })
        if ((linkedError || !linkedAuth?.user) && cleanPassword !== authPassword) {
          ;({ data: linkedAuth, error: linkedError } = await supabase.auth.signInWithPassword({
            email: targetEmail,
            password: cleanPassword,
          }))
        }

        if (linkedError?.code === "email_not_confirmed") {
          failLogin("Account pending email verification", toastId)
          return
        }
        if (linkedError || !linkedAuth?.user) {
          // The table password is stale (e.g. edited by an admin). The Auth
          // password is the source of truth.
          failLogin("Invalid credentials or login failed", toastId)
          return
        }
        userAuthData = linkedAuth.user
      }

      // Same alignment for the legacy/migration path: the "email already
      // registered" link branch signs into an Auth user whose metadata can be
      // stale, and admins may have edited the role in the table since signUp.
      await syncRoleMetadata(supabase, userAuthData, dbUser)

      if (isDefault || dbUser.is_first_login === true) {
        requirePasswordReset(userAuthData, dbUser, toastId)
        return
      }
      enterHub(dbUser.role, dbUser.username, toastId)
    } catch (err: any) {
      failLogin(err.message || "Authentication failed", toastId)
    }
  }

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    const p = newPassword.trim()
    if (p.length < 6) {
      toast.error("Password must be at least 6 characters long")
      return
    }
    if (p !== confirmPassword.trim()) {
      toast.error("Passwords do not match")
      return
    }
    if (DEFAULT_PASSWORDS.includes(p)) {
      toast.error("Cannot reuse default temporary password. Choose a new one.")
      return
    }

    setIsLoading(true)
    const toastId = toast.loading("Updating password and security settings...")
    const supabase = createClient()

    try {
      // 1. Update password AND clear the first-login flag in Auth metadata —
      // otherwise users with metadata.is_first_login get this screen on every login.
      // Also re-assert role/username/custom_id from the profile in the same call
      // so proxy.ts (which routes by metadata) agrees with the upcoming redirect.
      const pendingProfile = pendingUser?.dbUser
      const { error: authError } = await supabase.auth.updateUser({
        password: p,
        data: {
          is_first_login: false,
          ...(pendingProfile?.role
            ? {
                role: pendingProfile.role,
                username: pendingProfile.username,
                custom_id: pendingProfile.id,
              }
            : {}),
        },
      })

      if (authError) {
        setIsLoading(false)
        toast.error(`Auth Error: ${authError.message}`, { id: toastId })
        return
      }

      // 2. Sync flag back to the profile table (skip when no row id is known,
      // e.g. metadata-only accounts — .eq('id', undefined) silently fails)
      const dbId = pendingUser?.dbUser?.id
      if (dbId !== undefined && dbId !== null) {
        const { error: dbError } = await supabase
          .from("users")
          .update({ password: p, is_first_login: false })
          .eq("id", dbId)

        if (dbError) {
          console.warn("Syncing password without is_first_login column...", dbError.message)
          await supabase.from("users").update({ password: p }).eq("id", dbId)
        }
      }

      toast.success("Security update successful! Welcoming you in...", { id: toastId })
      const role = pendingUser?.dbUser?.role
      setTimeout(() => router.push(roleHome(role)), 800)
    } catch (err: any) {
      setIsLoading(false)
      toast.error(err.message || "Failed to update security credentials", { id: toastId })
    }
  }

  const handleAbortPasswordChange = async () => {
    // Leaving the reset screen must drop the half-authenticated session.
    // Local scope only: don't revoke sessions the user holds in other tabs/devices.
    const supabase = createClient()
    await supabase.auth.signOut({ scope: "local" })
    setPendingUser(null)
    setNewPassword("")
    setConfirmPassword("")
    setShowPasswordChange(false)
    setPassword("")
  }

  const handleDiscordLogin = async () => {
    setIsDiscordLoading(true)
    try {
      const supabase = createClient()
      const redirectTo = `${window.location.origin}/auth/callback`
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "discord",
        options: { redirectTo },
      })
      if (error) {
        setIsDiscordLoading(false)
        toast.error(`OAuth configuration error: ${error.message}`)
      }
    } catch (err: any) {
      setIsDiscordLoading(false)
      toast.error(err.message || "An unexpected error occurred")
    }
  }

  const passwordsMatch = confirmPassword.length > 0 && newPassword.trim() === confirmPassword.trim()

  return (
    <div className="w-full max-w-[380px]">
      {!showPasswordChange ? (
        <div className="relative bg-card/85 backdrop-blur-md border border-border rounded p-8 shadow-sm">
          <div className="space-y-2 text-center pb-5 pt-2">
            <div className="mx-auto bg-primary/10 border border-primary/20 h-10 w-10 rounded flex items-center justify-center mb-4 text-primary font-black text-sm tracking-tight">
              ZD
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">ZeroDown Hub</h1>
            <p className="text-[11px] text-muted-foreground">Access the developer & tester administration portal</p>
          </div>

          {errorParam && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 bg-red-500/10 border border-red-500/30 rounded p-3 text-left"
            >
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider block">Access Unauthorized</span>
                <span className="text-[10px] text-muted-foreground leading-snug block">
                  {errorParam === "not_in_server"
                    ? "You are not verified in the designated Discord server. Please contact an administrator."
                    : errorParam === "unauthorized_role"
                    ? "Your Discord user does not have an authorized role on the server."
                    : errorParam === "database_sync_failed"
                    ? "Unable to synchronize user session with the database. Please try again."
                    : `Authentication failed: ${errorParam}`}
                </span>
              </div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Username</Label>
              <Input
                id="username"
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => { setUsername(e.target.value); setFormError(null) }}
                aria-invalid={!!formError}
                className="bg-background border-border text-foreground h-10 rounded placeholder:text-muted-foreground/30 text-sm"
                placeholder="Enter username"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setFormError(null) }}
                  aria-invalid={!!formError}
                  className="bg-background border-border text-foreground h-10 rounded placeholder:text-muted-foreground/30 text-sm pr-10"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  tabIndex={-1}
                  className="absolute right-0 top-0 h-10 w-10 flex items-center justify-center text-muted-foreground/60 hover:text-foreground transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-[11px] text-red-400 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                {formError}
              </p>
            )}

            <div className="pt-2">
              <Button
                type="submit"
                disabled={isLoading || isDiscordLoading || !username.trim() || !password.trim()}
                className="w-full bg-primary hover:opacity-90 text-primary-foreground h-10 font-bold rounded flex items-center justify-center transition-all duration-200 cursor-pointer"
              >
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Authenticate"}
              </Button>
            </div>
          </form>

          <div className="relative my-5 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border/80"></div>
            </div>
            <span className="relative bg-card px-3 text-[10px] text-muted-foreground uppercase tracking-wider font-bold">Or continue with</span>
          </div>

          <Button
            type="button"
            onClick={handleDiscordLogin}
            disabled={isLoading || isDiscordLoading}
            className="w-full h-10 bg-[#5865F2] hover:bg-[#4752C4] text-white font-bold rounded transition-all duration-200 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-70 disabled:pointer-events-none"
          >
            {isDiscordLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-white" />
            ) : (
              <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.094 13.094 0 0 1-1.873-.894.077.077 0 0 1-.008-.128c.126-.093.252-.19.372-.287a.075.075 0 0 1 .077-.011c3.92 1.793 8.18 1.793 12.061 0a.073.073 0 0 1 .078.009c.12.099.246.195.373.289a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.156 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.156 2.418z" />
              </svg>
            )}
            <span>Login with Discord</span>
          </Button>
        </div>
      ) : (
        <div className="w-full">
          <div className="bg-card/85 backdrop-blur-md border border-border rounded overflow-hidden relative p-8 shadow-sm">
            <div className="absolute top-4 right-4 bg-red-500/15 text-red-400 px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wider font-bold flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" />
              <span>Security Update</span>
            </div>
            <div className="space-y-2 text-center pb-4 pt-2">
              <div className="mx-auto bg-foreground/10 text-foreground h-11 w-11 rounded-full flex items-center justify-center mb-3">
                <Lock className="w-5 h-5 stroke-[1.75]" />
              </div>
              <h1 className="text-base font-bold tracking-tight text-foreground">Secure Your Account</h1>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                For your safety, you must update your temporary default credentials before entering ZeroDown Hub.
              </p>
            </div>

            <form onSubmit={handlePasswordUpdate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">New Secure Password</Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showNewPassword ? "text" : "password"}
                    required
                    autoFocus
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="bg-background border-border text-foreground h-10 rounded text-sm placeholder:text-muted-foreground/30 pr-10"
                    placeholder="At least 6 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(v => !v)}
                    aria-label={showNewPassword ? "Hide password" : "Show password"}
                    tabIndex={-1}
                    className="absolute right-0 top-0 h-10 w-10 flex items-center justify-center text-muted-foreground/60 hover:text-foreground transition-colors cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type={showNewPassword ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={confirmPassword.length > 0 && !passwordsMatch}
                  className="bg-background border-border text-foreground h-10 rounded text-sm placeholder:text-muted-foreground/30"
                  placeholder="Repeat new password"
                />
              </div>

              <div className="bg-[#1c1917]/25 border border-border/80 rounded p-4 text-[10px] text-muted-foreground space-y-1.5 leading-relaxed">
                <strong className="text-foreground/90 font-bold block">Password Guidelines:</strong>
                <div className="flex items-center gap-1.5">
                  <Check className={`w-3.5 h-3.5 ${newPassword.trim().length >= 6 ? "text-green-500" : "text-muted-foreground/40"}`} />
                  <span>At least 6 characters long</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Check className={`w-3.5 h-3.5 ${newPassword && !DEFAULT_PASSWORDS.includes(newPassword.trim()) ? "text-green-500" : "text-muted-foreground/40"}`} />
                  <span>Not a common default password</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Check className={`w-3.5 h-3.5 ${passwordsMatch ? "text-green-500" : "text-muted-foreground/40"}`} />
                  <span>Both passwords match</span>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <Button
                  type="submit"
                  disabled={isLoading || newPassword.trim().length < 6 || !passwordsMatch}
                  className="w-full bg-green-600 hover:bg-green-600/90 text-zinc-950 h-10 font-bold rounded transition-colors flex items-center justify-center cursor-pointer"
                >
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Update Password & Login"}
                </Button>
                <button
                  type="button"
                  onClick={handleAbortPasswordChange}
                  disabled={isLoading}
                  className="w-full h-9 text-[11px] font-bold text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to login
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default function LoginScreen() {
  return (
    <div className="relative min-h-screen bg-background flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Decorative animated backdrop (drifting aurora glows over a faint grid) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="login-grid" />
        <div className="login-aurora login-aurora-1" />
        <div className="login-aurora login-aurora-2" />
        <div className="login-aurora login-aurora-3" />
      </div>
      <Suspense fallback={<Loader2 className="w-8 h-8 animate-spin text-primary" />}>
        <LoginContent />
      </Suspense>
      <div className="absolute bottom-0 inset-x-0">
        <AppVersionFooter />
      </div>
    </div>
  )
}
