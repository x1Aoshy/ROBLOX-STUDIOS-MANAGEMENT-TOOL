"use client"

import React, { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { 
  ListTodo, UploadCloud, MessageSquare, Bug, 
  Gamepad, ClipboardCheck, ChevronRight, X, Sparkles
} from "lucide-react"
import { Button } from "@/components/ui/button"

interface OnboardingTutorialProps {
  role: "Developer" | "Tester"
  onClose: () => void
}

interface Step {
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  color: string
}

export function OnboardingTutorial({ role, onClose }: OnboardingTutorialProps) {
  const [currentStep, setCurrentStep] = useState(0)

  const devSteps: Step[] = [
    {
      title: "Workspace Task Board",
      description: "Keep track of active workloads, start assigned items, and update your tasks' statuses on-the-fly. The workflow is color-coded to keep your eyes focused on what is important.",
      icon: ListTodo,
      color: "text-[#b8956a] bg-[#b8956a]/10 border-[#b8956a]/20"
    },
    {
      title: "Roblox Studio Evidence",
      description: "Ensure your changes are accepted quickly by attaching Roblox Studio build/compiled models (.rbxm) and gameplay evidence directly to cards for immediate verification.",
      icon: UploadCloud,
      color: "text-[#7a8da0] bg-[#7a8da0]/10 border-[#7a8da0]/20"
    },
    {
      title: "Real-time Team Sync",
      description: "Chat in dedicated channels or start private direct messaging loops. Share files and screenshots instantly to solve complex Roblox issues with the QA crew.",
      icon: MessageSquare,
      color: "text-[#7a9e7e] bg-[#7a9e7e]/10 border-[#7a9e7e]/20"
    }
  ]

  const testerSteps: Step[] = [
    {
      title: "Tester QA Dashboard",
      description: "Audit bug reports, review active fixes, and inspect submissions with full version histories. The dashboard gives you all the tools you need to maintain Roblox build quality.",
      icon: Gamepad,
      color: "text-[#b8956a] bg-[#b8956a]/10 border-[#b8956a]/20"
    },
    {
      title: "Incident Reporting Form",
      description: "Report bugs in seconds with severity classification, reproducible steps, and evidence uploads. Ensure developers get clear coordinates to replicate issues in Roblox Studio.",
      icon: Bug,
      color: "text-[#a05a50] bg-[#a05a50]/10 border-[#a05a50]/20"
    },
    {
      title: "Two-way Fix Verifications",
      description: "Confirm and test patches submitted by devs. Verify fixes directly or deny them to reopen tickets, prompting developers with a clear and structured reason.",
      icon: ClipboardCheck,
      color: "text-[#7a9e7e] bg-[#7a9e7e]/10 border-[#7a9e7e]/20"
    }
  ]

  const steps = role === "Tester" ? testerSteps : devSteps
  const step = steps[currentStep]
  const IconComponent = step.icon

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(prev => prev + 1)
    } else {
      localStorage.setItem("tutorial_completed", "true")
      onClose()
    }
  }

  const handleSkip = () => {
    localStorage.setItem("tutorial_completed", "true")
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/75 z-[9999] flex items-center justify-center p-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 30 }}
        transition={{ type: "spring", damping: 25, stiffness: 220 }}
        className="bg-card/95 backdrop-blur-md border border-border/60 w-full max-w-md rounded-2xl overflow-hidden shadow-[0_15px_40px_rgba(0,0,0,0.4)] relative"
      >
        {/* Top Accent Gradient Bar */}
        <div className="h-2 w-full bg-gradient-to-r from-[#b8956a] via-[#7a8da0] to-[#7a9e7e]" />
        
        {/* Close Icon Button */}
        <button 
          onClick={handleSkip}
          className="absolute top-5 right-5 text-muted-foreground hover:text-foreground transition-all p-1.5 rounded-full hover:bg-muted active:scale-90"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-8 space-y-7">
          {/* Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-[#b8956a]/15 text-[#b8956a] border border-[#b8956a]/25 shadow-sm">
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            <span>Interactive Onboarding</span>
          </div>

          {/* Stepper progress dots */}
          <div className="flex items-center gap-2">
            {steps.map((_, idx) => (
              <div 
                key={idx} 
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === currentStep ? "w-8 bg-[#b8956a]" : "w-2 bg-muted/60"
                }`}
              />
            ))}
          </div>

          {/* Animating content card */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 15 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -15 }}
              transition={{ type: "spring", damping: 20, stiffness: 180 }}
              className="space-y-4 py-2"
            >
              {/* Icon Container */}
              <div className={`w-16 h-16 rounded-xl border flex items-center justify-center ${step.color} shadow-sm transition-all duration-300`}>
                <IconComponent className="w-8 h-8 stroke-[1.25]" />
              </div>

              {/* Title & Description */}
              <div className="space-y-2.5">
                <h3 className="text-lg font-extrabold tracking-tight text-foreground flex items-center gap-2">
                  <span className="text-sm text-[#b8956a] font-mono font-bold">0{currentStep + 1}.</span>
                  {step.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {step.description}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Control Footer */}
          <div className="flex items-center justify-between border-t border-border pt-6">
            <button 
              onClick={handleSkip}
              className="text-[11px] font-extrabold text-muted-foreground hover:text-foreground transition-all hover:translate-x-0.5 active:scale-95"
            >
              Skip Introduction
            </button>

            <Button 
              onClick={handleNext}
              className="bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 h-10 px-5 text-xs font-bold rounded-full shadow-[0_4px_14px_0_rgba(184,149,106,0.15)] flex items-center gap-1.5"
            >
              <span>{currentStep === steps.length - 1 ? "Get Started" : "Continue"}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
