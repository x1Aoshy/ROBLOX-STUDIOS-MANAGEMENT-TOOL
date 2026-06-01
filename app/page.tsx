"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"
import { loginUser } from "@/lib/db"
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
    
    try {
      const { user, error } = await loginUser(username, password)
      setIsLoading(false)

      if (error || !user) {
        toast.error("Invalid username or password", { id: toastId })
        return
      }

      // MAGIA DE SEGURIDAD: Creamos un token de expiración (Ej: 8 horas de sesión)
      const SESSION_DURATION_HOURS = 8
      const tokenExpiry = Date.now() + (SESSION_DURATION_HOURS * 60 * 60 * 1000)
      
      // Guardamos al usuario y su tiempo de expiración
      const sessionData = { ...user, tokenExpiry }
      localStorage.setItem('currentUser', JSON.stringify(sessionData))
      
      toast.success(`Welcome back, ${user.username}!`, { id: toastId })
      
      // Breve retraso para que el usuario aprecie el toast de éxito
      setTimeout(() => {
        if (user.role === 'Admin') router.push("/admin")
        else if (user.role === 'Tester') router.push("/tester")
        else router.push("/dashboard")
      }, 600)
    } catch (err) {
      setIsLoading(false)
      toast.error("Authentication failed", { id: toastId })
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
