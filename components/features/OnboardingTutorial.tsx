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
      description: "Manage your assigned workspace tasks, check requirements, and update task statuses dynamically.",
      icon: ListTodo,
      color: "text-[#b8956a] bg-[#b8956a]/10 border-[#b8956a]/20"
    },
    {
      title: "Roblox Studio Evidence",
      description: "Upload compiled studio evidence files (.rbxm) directly into task cards to notify QA evaluators.",
      icon: UploadCloud,
      color: "text-[#7a8da0] bg-[#7a8da0]/10 border-[#7a8da0]/20"
    },
    {
      title: "Team Communication",
      description: "Coordinate in real-time with admins and testers via custom channels and direct messages.",
      icon: MessageSquare,
      color: "text-[#7a9e7e] bg-[#7a9e7e]/10 border-[#7a9e7e]/20"
    }
  ]

  const testerSteps: Step[] = [
    {
      title: "QA Center Hub",
      description: "Audit bug reports, review active fixes, and inspect submissions with full version histories.",
      icon: Gamepad,
      color: "text-[#b8956a] bg-[#b8956a]/10 border-[#b8956a]/20"
    },
    {
      title: "Incident Reporting",
      description: "File precise bug reports, classify severities, and attach evidence videos or screenshots.",
      icon: Bug,
      color: "text-[#a05a50] bg-[#a05a50]/10 border-[#a05a50]/20"
    },
    {
      title: "Fix Verifications",
      description: "Verify patches from developers, approve fixes to close tickets, or request changes with revision logs.",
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
    <div className="fixed inset-0 bg-black/70 z-[9999] flex items-center justify-center p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="bg-card border border-border w-full max-w-md rounded-lg overflow-hidden shadow-2xl relative"
      >
        {/* Header decoration */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#b8956a] via-[#7a8da0] to-[#7a9e7e]" />
        
        {/* Close Button */}
        <button 
          onClick={handleSkip}
          className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors p-1 rounded-full hover:bg-muted"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 md:p-8 space-y-6">
          {/* Badge */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#b8956a]/15 text-[#b8956a] border border-[#b8956a]/20">
            <Sparkles className="w-3 h-3" />
            <span>Welcome Tutorial</span>
          </div>

          {/* Stepper progress dots */}
          <div className="flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <div 
                key={idx} 
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === currentStep ? "w-6 bg-primary" : "w-1.5 bg-muted"
                }`}
              />
            ))}
          </div>

          {/* Animating content card */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4 py-2"
            >
              {/* Icon Container */}
              <div className={`w-14 h-14 rounded-md border flex items-center justify-center ${step.color} shadow-sm`}>
                <IconComponent className="w-7 h-7 stroke-[1.5]" />
              </div>

              {/* Title & Description */}
              <div className="space-y-2">
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-mono">0{currentStep + 1}.</span>
                  {step.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {step.description}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Control Footer */}
          <div className="flex items-center justify-between border-t border-border pt-5">
            <button 
              onClick={handleSkip}
              className="text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              Skip Introduction
            </button>

            <Button 
              onClick={handleNext}
              className="bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 text-xs font-bold rounded shadow-md shadow-primary/10 flex items-center gap-1.5"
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
