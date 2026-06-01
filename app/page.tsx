"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { motion } from "framer-motion"

export default function LoginScreen() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    const toastId = toast.loading("Authenticating...")
    
    const supabase = createClient()
    const syntheticEmail = `${username.trim().toLowerCase()}@gmail.com`
    
    try {
      // 1. Fetch user from custom database first to check migration state and verify credentials
      const { data: dbUser, error: dbError } = await supabase
        .from('users')
        .select('*')
        .ilike('username', username.trim())
        .eq('password', password)
        .maybeSingle()

      if (dbError || !dbUser) {
        // Fallback: Try direct login in case they are already in Supabase Auth but not matching custom table credentials
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: syntheticEmail,
          password
        })
        
        if (authError || !authData.user) {
          setIsLoading(false)
          toast.error("Invalid username or password", { id: toastId })
          return
        }
        
        toast.success(`Welcome back, ${authData.user.user_metadata?.username || username}!`, { id: toastId })
        const role = authData.user.user_metadata?.role || 'Developer'
        setTimeout(() => {
          if (role === 'Admin') router.push("/admin")
          else if (role === 'Tester') router.push("/tester")
          else router.push("/dashboard")
        }, 600)
        return
      }

      // 2. We found the database profile! Check if they need to be registered in Supabase Auth
      if (!dbUser.auth_id) {
        console.log("Migrating user to Supabase Auth...");
        
        // Attempt to sign up the user
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: syntheticEmail,
          password: password,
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
              password
            })

            if (authError || !authData.user) {
              setIsLoading(false)
              toast.error("Authentication failed. Please verify credentials.", { id: toastId })
              return
            }

            // Link the existing auth user's ID
            await supabase.from('users').update({ auth_id: authData.user.id }).eq('id', dbUser.id)
            dbUser.auth_id = authData.user.id
          } else {
            setIsLoading(false)
            toast.error(`Auth Error: ${signUpError.message}`, { id: toastId })
            return
          }
        } else if (signUpData.user) {
          // Update auth_id in custom table
          await supabase.from('users').update({ auth_id: signUpData.user.id }).eq('id', dbUser.id)
          dbUser.auth_id = signUpData.user.id
          
          if (!signUpData.session) {
            // Sign in manually if session is not active automatically
            const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
              email: syntheticEmail,
              password
            })
            
            if (authError) {
              setIsLoading(false)
              toast.error("Account created, but pending verification.", { id: toastId })
              return
            }
          }
        }
      } else {
        // 3. User is already migrated! Perform standard Supabase Auth sign in
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
          email: syntheticEmail,
          password
        })

        if (authError || !authData.user) {
          setIsLoading(false)
          toast.error("Invalid credentials or login failed", { id: toastId })
          return
        }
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


  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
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
    </div>
  )
}
