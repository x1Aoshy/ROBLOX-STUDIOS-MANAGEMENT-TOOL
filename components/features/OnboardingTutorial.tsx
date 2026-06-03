"use client"

import React, { useState } from "react"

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
      color: "text-foreground bg-foreground/10 border-foreground/20"
    },
    {
      title: "Roblox Studio Evidence",
      description: "Ensure your changes are accepted quickly by attaching Roblox Studio build/compiled models (.rbxm) and gameplay evidence directly to cards for immediate verification.",
      icon: UploadCloud,
      color: "text-[#7a8da0] bg-[#7a8da0]/10 border-[#7a8da0]/20"
    },
    {
      title: "Real-time Team Sync",
      description: "Chat in dedicated channels or start private direct messaging loops. Share files and screenshots instantly to solve complex Roblox issues with the Tester crew.",
      icon: MessageSquare,
      color: "text-[#7a9e7e] bg-[#7a9e7e]/10 border-[#7a9e7e]/20"
    }
  ]

  const testerSteps: Step[] = [
    {
      title: "Tester Dashboard",
      description: "Audit bug reports, review active fixes, and inspect submissions with full version histories. The dashboard gives you all the tools you need to maintain Roblox build quality.",
      icon: Gamepad,
      color: "text-foreground bg-foreground/10 border-foreground/20"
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
    <div className="fixed inset-0 bg-black/80 z-[9999] flex items-center justify-center p-4">
      <div
        className="bg-card border border-border w-full max-w-md rounded overflow-hidden shadow-2xl relative"
      >
        {/* Top Accent Gradient Bar */}
        <div className="h-1 w-full bg-border" />
        
        {/* Close Icon Button */}
        <button 
          onClick={handleSkip}
          className="absolute top-5 right-5 text-muted-foreground hover:text-foreground transition-all p-1.5 rounded-full hover:bg-muted active:scale-90"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-8 space-y-7">
          {/* Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-foreground/10 text-foreground border border-foreground/25">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Interactive Onboarding</span>
          </div>

          {/* Stepper progress dots */}
          <div className="flex items-center gap-2">
            {steps.map((_, idx) => (
              <div 
                key={idx} 
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === currentStep ? "w-8 bg-foreground" : "w-2 bg-muted/60"
                }`}
              />
            ))}
          </div>

          {/* Animating content card */}
          
            <div
              key={currentStep}
              className="space-y-4 py-2"
            >
              {/* Icon Container */}
              <div className={`w-16 h-16 rounded border flex items-center justify-center ${step.color} transition-all duration-300`}>
                <IconComponent className="w-8 h-8 stroke-[1.25]" />
              </div>

              {/* Title & Description */}
              <div className="space-y-2.5">
                <h3 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                  <span className="text-sm text-foreground font-mono font-bold">0{currentStep + 1}.</span>
                  {step.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {step.description}
                </p>
              </div>
            </div>
          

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
              className="bg-primary text-primary-foreground hover:bg-primary/90 active:scale-95 transition-all duration-200 h-10 px-5 text-xs font-bold rounded-full flex items-center gap-1.5"
            >
              <span>{currentStep === steps.length - 1 ? "Get Started" : "Continue"}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
