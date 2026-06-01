"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2, ShieldAlert, Lock, Check } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { motion, AnimatePresence } from "framer-motion"

export default function LoginScreen() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")

  // Security Force-Update states
  const [showPasswordChange, setShowPasswordChange] = useState(false)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [pendingUser, setPendingUser] = useState<any>(null)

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

      // 2. We found the database profile! Check if they need to be registered in Supabase Auth
      if (!dbUser.auth_id) {
        console.log("Migrating user to Supabase Auth...");
        
        // Attempt to sign up the user
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: syntheticEmail,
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
              email: syntheticEmail,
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
              email: syntheticEmail,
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
          email: syntheticEmail,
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

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <AnimatePresence mode="wait">
        {!showPasswordChange ? (
          <motion.div 
            key="login-form"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="w-full max-w-[340px]"
          >
            <div className="bg-card border border-border rounded-md overflow-hidden">
              <div className="space-y-2 text-center pb-5 pt-8 px-8">
                <div className="mx-auto bg-muted dark:bg-primary h-10 w-10 rounded-md flex items-center justify-center mb-4 text-zinc-800 dark:text-zinc-900 font-bold text-base tracking-tight">ZD</div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">ZeroDown Hub</h1>
              </div>
              <form onSubmit={handleLogin}>
                <div className="space-y-4 px-8 pb-6">
                  <div className="space-y-1.5">
                    <Label htmlFor="username" className="text-[11px] text-muted-foreground font-medium uppercase tracking-wide">Username</Label>
                    <Input id="username" type="text" required value={username} onChange={(e) => setUsername(e.target.value)} className="bg-background border-border text-foreground h-10 rounded-md" placeholder="Enter username" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="password" className="text-[11px] text-muted-foreground font-medium uppercase tracking-wide">Password</Label>
                    <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="bg-background border-border text-foreground h-10 rounded-md" placeholder="••••••••" />
                  </div>
                </div>
                <div className="border-t border-border">
                  <div className="px-8 py-5">
                    <Button type="submit" disabled={isLoading} className="w-full bg-primary text-primary-foreground hover:opacity-90 h-10 font-semibold rounded-md">
                      {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Authenticate"}
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="password-change-form"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="w-full max-w-[350px]"
          >
            <div className="bg-card border border-border rounded-md overflow-hidden shadow-2xl relative">
              <div className="absolute top-4 right-4 bg-[#a05a50]/15 text-[#a05a50] px-2 py-0.5 rounded text-[9px] uppercase tracking-wider font-bold flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                <span>Security Update</span>
              </div>
              <div className="space-y-2 text-center pb-4 pt-8 px-8">
                <div className="mx-auto bg-[#b8956a]/15 text-[#b8956a] h-11 w-11 rounded-full flex items-center justify-center mb-3">
                  <Lock className="w-5 h-5 stroke-[1.75]" />
                </div>
                <h1 className="text-base font-bold tracking-tight text-foreground">Secure Your Account</h1>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  For your safety, you must update your temporary default credentials before entering ZeroDown Hub.
                </p>
              </div>
              
              <form onSubmit={handlePasswordUpdate}>
                <div className="space-y-4 px-8 pb-5">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-password" className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wide">New Secure Password</Label>
                    <Input 
                      id="new-password" 
                      type="password" 
                      required 
                      value={newPassword} 
                      onChange={(e) => setNewPassword(e.target.value)} 
                      className="bg-background border-border text-foreground h-10 rounded-md text-sm placeholder:text-muted-foreground/40" 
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
                      className="bg-background border-border text-foreground h-10 rounded-md text-sm placeholder:text-muted-foreground/40" 
                      placeholder="Repeat new password" 
                    />
                  </div>

                  <div className="bg-[#1c1917]/20 border border-border/80 rounded p-3 text-[10px] text-muted-foreground space-y-1.5 leading-relaxed">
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
                </div>

                <div className="border-t border-border">
                  <div className="px-8 py-5">
                    <Button type="submit" disabled={isLoading} className="w-full bg-[#7a9e7e] hover:bg-[#7a9e7e]/90 text-zinc-950 h-10 font-bold rounded-md transition-colors shadow shadow-[#7a9e7e]/10 flex items-center justify-center">
                      {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Update Password & Login"}
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

