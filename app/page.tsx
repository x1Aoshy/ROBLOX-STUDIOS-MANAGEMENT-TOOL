"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Loader2, ShieldAlert } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { motion } from "framer-motion"

function LoginContent() {
  const [isLoading, setIsLoading] = useState(false)
  const searchParams = useSearchParams()
  const errorParam = searchParams.get("error")

  useEffect(() => {
    if (errorParam === "not_in_server") {
      toast.error("Access Denied: You must be a member of the Discord server.", {
        duration: 5000,
      })
    } else if (errorParam) {
      toast.error(`Authentication error: ${errorParam}`)
    }
  }, [errorParam])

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
    <div className="w-full max-w-[400px]">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden bg-card/45 backdrop-blur-xl border border-border/60 rounded-2xl shadow-[0_8px_32px_0_rgba(0,0,0,0.2)] dark:shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] p-8"
      >
        {/* Decorative subtle background glows */}
        <div className="absolute -top-10 -left-10 w-28 h-28 bg-primary/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-10 -right-10 w-28 h-28 bg-[#5865F2]/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-col items-center text-center space-y-6">
          {/* Logo Badge */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.15, type: "spring", stiffness: 200, damping: 15 }}
            className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center border border-primary/20 text-primary font-black tracking-tight text-lg shadow-[0_0_15px_rgba(255,255,255,0.02)]"
          >
            ZD
          </motion.div>

          {/* Heading */}
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight bg-gradient-to-b from-foreground to-foreground/75 bg-clip-text text-transparent">
              ZeroDown Hub
            </h1>
            <p className="text-xs text-muted-foreground max-w-[280px]">
              Access the developers and testers portal. Secure authorization via Discord.
            </p>
          </div>

          {/* Error Alert Message */}
          {errorParam === "not_in_server" && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full flex items-start gap-2.5 bg-[#a05a50]/10 border border-[#a05a50]/30 rounded-xl p-3 text-left"
            >
              <ShieldAlert className="w-4 h-4 text-[#a05a50] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold text-[#a05a50] uppercase tracking-wider block">Access Unauthorized</span>
                <span className="text-[11px] text-muted-foreground leading-snug block">
                  You are not verified in the designated Discord server. Please contact an administrator.
                </span>
              </div>
            </motion.div>
          )}

          {/* Action Button */}
          <div className="w-full pt-2">
            <Button
              onClick={handleDiscordLogin}
              disabled={isLoading}
              className="w-full h-12 bg-[#5865F2] hover:bg-[#4752C4] text-white font-bold rounded-xl shadow-[0_4px_14px_rgba(88,101,242,0.3)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-3 cursor-pointer disabled:opacity-75 disabled:pointer-events-none"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : (
                <>
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.094 13.094 0 0 1-1.873-.894.077.077 0 0 1-.008-.128c.126-.093.252-.19.372-.287a.075.075 0 0 1 .077-.011c3.92 1.793 8.18 1.793 12.061 0a.073.073 0 0 1 .078.009c.12.099.246.195.373.289a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.156 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.156 2.418z" />
                  </svg>
                  <span>Continue with Discord</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </motion.div>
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
