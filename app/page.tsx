"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader2 } from "lucide-react"
import { getDB, INITIAL_USERS } from "@/lib/db"

export default function LoginScreen() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")

  // Inicializar DB la primera vez que se abre la app
  useEffect(() => { getDB('users', INITIAL_USERS); }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    
    const users = getDB('users', INITIAL_USERS);
    const user = users.find((u: any) => u.username.toLowerCase() === username.toLowerCase() && u.password === password);

    setTimeout(() => {
      setIsLoading(false)
      if (user) {
        localStorage.setItem('currentUser', JSON.stringify(user));
        toast.success(`Welcome back, ${user.username}!`);
        // Si es Admin lo mandamos al panel, si es dev al dashboard
        if (user.role === 'Admin') router.push("/admin");
        else router.push("/dashboard");
      } else {
        toast.error("Invalid username or password");
      }
    }, 1000)
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-[360px]">
        <Card className="border-zinc-800 bg-zinc-900 rounded-2xl overflow-hidden text-zinc-100">
          <CardHeader className="space-y-2 text-center pb-6 pt-8">
            <div className="mx-auto bg-white h-12 w-12 rounded-xl flex items-center justify-center mb-4 text-zinc-900 font-bold text-xl">ZD</div>
            <CardTitle className="text-2xl font-semibold">ZeroDown Hub</CardTitle>
            <CardDescription className="text-zinc-400 text-xs font-medium uppercase tracking-wider">Log in to your account</CardDescription>
          </CardHeader>
          <form onSubmit={handleLogin}>
            <CardContent className="space-y-6 px-8 pb-10">
              <div className="space-y-1.5">
                <Label htmlFor="username" className="text-xs text-zinc-400 font-semibold uppercase">Username (e.g. John Doe)</Label>
                <Input id="username" type="text" required value={username} onChange={(e) => setUsername(e.target.value)} className="bg-zinc-950 border-zinc-800 text-zinc-100 h-10" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs text-zinc-400 font-semibold uppercase">Password (e.g. dev123)</Label>
                <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="bg-zinc-950 border-zinc-800 text-zinc-100 h-10" />
              </div>
            </CardContent>
            <div className="bg-zinc-950/50 border-t border-zinc-800/80">
              <CardFooter className="px-8 py-6">
                <Button type="submit" disabled={isLoading} className="w-full bg-white text-zinc-900 hover:bg-zinc-200 h-10 font-bold">
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Log in"}
                </Button>
              </CardFooter>
            </div>
          </form>
        </Card>
      </motion.div>
    </div>
  )
}