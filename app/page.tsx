"use client"

import { useState, useEffect, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, ShieldAlert, Lock, Check } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { motion, AnimatePresence } from "framer-motion"

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const errorParam = searchParams.get("error")

  const [isLoading, setIsLoading] = useState(false)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")

  // Security Force-Update states
  const [showPasswordChange, setShowPasswordChange] = useState(false)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [pendingUser, setPendingUser] = useState<any>(null)

  useEffect(() => {
    if (errorParam === "not_in_server") {
      toast.error("Access Denied: You must be a member of the Discord server.", {
        duration: 5000,
      })
    } else if (errorParam === "database_sync_failed") {
      toast.error("Access Denied: Failed to sync your profile with the database.")
    } else if (errorParam === "unauthorized_role") {
      toast.error("Access Denied: Your Discord account does not have an authorized role.")
    } else if (errorParam) {
      toast.error(`Authentication error: ${errorParam}`)
    }
  }, [errorParam])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    const toastId = toast.loading("Authenticating...")
    
    const supabase = createClient()
    const syntheticEmail = `${username.trim().toLowerCase()}@gmail.com`
    
    const cleanPassword = password.trim()
    // Helper to send correct length password to Supabase Auth (minimum 6 chars requirement)
    const getAuthPassword = (p: string) => p === "1234" ? "123456" : p
    const authPassword = getAuthPassword(cleanPassword)

    const isDefault = cleanPassword === "1234" || cleanPassword === "123456" || cleanPassword === "ZeroDown2024!"

    try {
      // 1. Fetch user from custom database first to check migration state and verify credentials
      const { data: dbUser, error: dbError } = await supabase
        .from('users')
        .select('*')
        .ilike('username', username.trim())
        .eq('password', cleanPassword)
        .maybeSingle()

      if (dbError || !dbUser) {
        // Fallback: Try direct login in case they are already in Supabase Auth but not matching custom table credentials
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: syntheticEmail,
          password: authPassword
        })
        
        if (authError || !authData.user) {
          setIsLoading(false)
          toast.error("Invalid username or password", { id: toastId })
          return
        }
        
        const role = authData.user.user_metadata?.role || 'Developer'
        const customId = authData.user.user_metadata?.custom_id
        const userObj = { id: customId, username: authData.user.user_metadata?.username || username, role }

        const isDefaultPassword = isDefault || authData.user.user_metadata?.is_first_login === true

        if (isDefaultPassword) {
          toast.success("Credentials accepted. Password update required.", { id: toastId })
          setIsLoading(false)
          setPendingUser({ authUser: authData.user, dbUser: userObj })
          setShowPasswordChange(true)
          return
        }

        toast.success(`Welcome back, ${userObj.username}!`, { id: toastId })
        setTimeout(() => {
          if (role === 'Admin') router.push("/admin")
          else if (role === 'Tester') router.push("/tester")
          else router.push("/dashboard")
        }, 600)
        return
      }

      const isDefaultPassword = isDefault || dbUser.is_first_login === true
      let userAuthData: any = null
      const targetEmail = dbUser.email || syntheticEmail

      // 2. We found the database profile! Check if they need to be registered in Supabase Auth
      if (!dbUser.auth_id && !dbUser.id) {
        console.log("Migrating user to Supabase Auth...");
        
        // Attempt to sign up the user
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: targetEmail,
          password: authPassword,
          options: {
            data: {
              role: dbUser.role,
              username: dbUser.username,
              custom_id: dbUser.id
            }
          }
        })

        if (signUpError) {
          // If they already exist in Supabase Auth, perform standard sign in and link auth_id
          if (signUpError.message.includes("already registered") || signUpError.code === 'email_exists') {
            const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
              email: targetEmail,
              password: authPassword
            })

            if (authError || !authData.user) {
              setIsLoading(false)
              toast.error("Authentication failed. Please verify credentials.", { id: toastId })
              return
            }

            // Link the existing auth user's ID
            await supabase.from('users').update({ auth_id: authData.user.id }).eq('id', dbUser.id)
            dbUser.auth_id = authData.user.id
            userAuthData = authData.user
          } else {
            setIsLoading(false)
            toast.error(`Auth Error: ${signUpError.message}`, { id: toastId })
            return
          }
        } else if (signUpData.user) {
          // Update auth_id in custom table
          await supabase.from('users').update({ auth_id: signUpData.user.id }).eq('id', dbUser.id)
          dbUser.auth_id = signUpData.user.id
          userAuthData = signUpData.user
          
          if (!signUpData.session) {
            // Sign in manually if session is not active automatically
            const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
              email: targetEmail,
              password: authPassword
            })
            
            if (authError) {
              setIsLoading(false)
              toast.error("Account created, but pending verification.", { id: toastId })
              return
            }
            userAuthData = authData.user
          }
        }
      } else {
        // 3. User is already migrated! Perform standard Supabase Auth sign in
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: targetEmail,
          password: authPassword
        })

        if (authError || !authData.user) {
          setIsLoading(false)
          toast.error("Invalid credentials or login failed", { id: toastId })
          return
        }
        userAuthData = authData.user
      }

      if (isDefaultPassword) {
        toast.success("Credentials accepted. Password update required.", { id: toastId })
        setIsLoading(false)
        setPendingUser({ authUser: userAuthData, dbUser: dbUser })
        setShowPasswordChange(true)
        return
      }

      toast.success(`Welcome back, ${dbUser.username}!`, { id: toastId })
      
      setTimeout(() => {
        if (dbUser.role === 'Admin') router.push("/admin")
        else if (dbUser.role === 'Tester') router.push("/tester")
        else router.push("/dashboard")
      }, 600)
      
    } catch (err: any) {
      setIsLoading(false)
      toast.error(err.message || "Authentication failed", { id: toastId })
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
    const defaultPasswords = ["1234", "123456", "ZeroDown2024!"]
    if (defaultPasswords.includes(p)) {
      toast.error("Cannot reuse default temporary password. Choose a new one.")
      return
    }

    setIsLoading(true)
    const toastId = toast.loading("Updating password and security settings...")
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

      // 2. Sync password back to custom database table
      const { error: dbError } = await supabase
        .from('users')
        .update({ password: p, is_first_login: false })
        .eq('id', pendingUser.dbUser.id)

      if (dbError) {
        console.warn("Syncing password without is_first_login column...", dbError.message)
        await supabase
          .from('users')
          .update({ password: p })
          .eq('id', pendingUser.dbUser.id)
      }

      toast.success("Security update successful! Welcoming you in...", { id: toastId })
      
      const role = pendingUser.dbUser.role
      setTimeout(() => {
        if (role === 'Admin') router.push("/admin")
        else if (role === 'Tester') router.push("/tester")
        else router.push("/dashboard")
      }, 800)
    } catch (err: any) {
      setIsLoading(false)
      toast.error(err.message || "Failed to update security credentials", { id: toastId })
    }
  }

  const handleDiscordLogin = async () => {
    setIsLoading(true)
    const toastId = toast.loading("Connecting to Discord...")
    
    try {
      const supabase = createClient()
      const redirectTo = `${window.location.origin}/auth/callback`
      
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "discord",
        options: {
          redirectTo,
        },
      })

      if (error) {
        setIsLoading(false)
        toast.error(`OAuth configuration error: ${error.message}`, { id: toastId })
      }
    } catch (err: any) {
      setIsLoading(false)
      toast.error(err.message || "An unexpected error occurred", { id: toastId })
    }
  }

  return (
    <div className="w-full max-w-[380px]">
      <AnimatePresence mode="wait">
        {!showPasswordChange ? (
          <motion.div 
            key="login-form"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="relative overflow-hidden bg-card/45 backdrop-blur-xl border border-border/60 rounded-2xl shadow-[0_8px_32px_0_rgba(0,0,0,0.25)] p-8"
          >
            {/* Decorative glows */}
            <div className="absolute -top-10 -left-10 w-24 h-24 bg-primary/10 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute -bottom-10 -right-10 w-24 h-24 bg-[#5865F2]/10 rounded-full blur-2xl pointer-events-none" />

            <div className="space-y-2 text-center pb-5 pt-2">
              <div className="mx-auto bg-primary/10 border border-primary/20 h-10 w-10 rounded-xl flex items-center justify-center mb-4 text-primary font-black text-sm tracking-tight shadow-[0_0_15px_rgba(255,255,255,0.02)]">
                ZD
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight bg-gradient-to-b from-foreground to-foreground/80 bg-clip-text text-transparent">ZeroDown Hub</h1>
              <p className="text-[11px] text-muted-foreground">Access the developer & tester administration portal</p>
            </div>

            {errorParam && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mb-4 flex items-start gap-2.5 bg-[#a05a50]/10 border border-[#a05a50]/30 rounded-xl p-3 text-left"
              >
                <ShieldAlert className="w-4 h-4 text-[#a05a50] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold text-[#a05a50] uppercase tracking-wider block">Access Unauthorized</span>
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
              </motion.div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="username" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Username</Label>
                <Input 
                  id="username" 
                  type="text" 
                  required 
                  value={username} 
                  onChange={(e) => setUsername(e.target.value)} 
                  className="bg-background border-border text-foreground h-10 rounded-xl placeholder:text-muted-foreground/30 text-sm" 
                  placeholder="Enter username" 
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Password</Label>
                <Input 
                  id="password" 
                  type="password" 
                  required 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  className="bg-background border-border text-foreground h-10 rounded-xl placeholder:text-muted-foreground/30 text-sm" 
                  placeholder="••••••••" 
                />
              </div>
              
              <div className="pt-2">
                <Button type="submit" disabled={isLoading} className="w-full bg-primary hover:opacity-90 text-primary-foreground h-10 font-bold rounded-xl flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer">
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Authenticate"}
                </Button>
              </div>
            </form>

            {/* Elegant Divider */}
            <div className="relative my-5 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border/80"></div>
              </div>
              <span className="relative bg-[#1a1716] dark:bg-[#131110] px-3 text-[10px] text-muted-foreground uppercase tracking-wider font-bold">Or continue with</span>
            </div>

            {/* Discord OAuth button */}
            <Button
              type="button"
              onClick={handleDiscordLogin}
              disabled={isLoading}
              className="w-full h-10 bg-[#5865F2] hover:bg-[#4752C4] text-white font-bold rounded-xl shadow-[0_4px_14px_rgba(88,101,242,0.2)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-70 disabled:pointer-events-none"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <>
                  <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.094 13.094 0 0 1-1.873-.894.077.077 0 0 1-.008-.128c.126-.093.252-.19.372-.287a.075.075 0 0 1 .077-.011c3.92 1.793 8.18 1.793 12.061 0a.073.073 0 0 1 .078.009c.12.099.246.195.373.289a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.156 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.156 2.418z" />
                  </svg>
                  <span>Login with Discord</span>
                </>
              )}
            </Button>
          </motion.div>
        ) : (
          <motion.div 
            key="password-change-form"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-2xl relative p-8">
              <div className="absolute top-4 right-4 bg-[#a05a50]/15 text-[#a05a50] px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wider font-bold flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                <span>Security Update</span>
              </div>
              <div className="space-y-2 text-center pb-4 pt-2">
                <div className="mx-auto bg-[#b8956a]/15 text-[#b8956a] h-11 w-11 rounded-full flex items-center justify-center mb-3">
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
                  <Input 
                    id="new-password" 
                    type="password" 
                    required 
                    value={newPassword} 
                    onChange={(e) => setNewPassword(e.target.value)} 
                    className="bg-background border-border text-foreground h-10 rounded-xl text-sm placeholder:text-muted-foreground/30" 
                    placeholder="At least 6 characters" 
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm-password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">Confirm New Password</Label>
                  <Input 
                    id="confirm-password" 
                    type="password" 
                    required 
                    value={confirmPassword} 
                    onChange={(e) => setConfirmPassword(e.target.value)} 
                    className="bg-background border-border text-foreground h-10 rounded-xl text-sm placeholder:text-muted-foreground/30" 
                    placeholder="Repeat new password" 
                  />
                </div>

                <div className="bg-[#1c1917]/25 border border-border/80 rounded-xl p-4 text-[10px] text-muted-foreground space-y-1.5 leading-relaxed">
                  <strong className="text-foreground/90 font-bold block">Password Guidelines:</strong>
                  <div className="flex items-center gap-1.5">
                    <Check className={`w-3.5 h-3.5 ${newPassword.length >= 6 ? "text-[#7a9e7e]" : "text-muted-foreground/40"}`} />
                    <span>At least 6 characters long</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className={`w-3.5 h-3.5 ${newPassword && !["1234", "123456", "ZeroDown2024!"].includes(newPassword) ? "text-[#7a9e7e]" : "text-muted-foreground/40"}`} />
                    <span>Not a common default password</span>
                  </div>
                </div>

                <div className="pt-2">
                  <Button type="submit" disabled={isLoading} className="w-full bg-[#7a9e7e] hover:bg-[#7a9e7e]/90 text-zinc-950 h-10 font-bold rounded-xl transition-colors shadow shadow-[#7a9e7e]/10 flex items-center justify-center cursor-pointer">
                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Update Password & Login"}
                  </Button>
                </div>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function LoginScreen() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <Suspense fallback={<Loader2 className="w-8 h-8 animate-spin text-primary" />}>
        <LoginContent />
      </Suspense>
    </div>
  )
}
