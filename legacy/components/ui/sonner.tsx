"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "group toast group-[.toaster]:bg-[#24211e] group-[.toaster]:text-foreground group-[.toaster]:border-[#8c8279]/30 group-[.toaster]:shadow-lg",
          title: "group-[.toast]:text-foreground group-[.toast]:font-semibold",
          description: "group-[.toast]:text-muted-foreground",
          success: "group-[.toaster]:bg-[#7a9e7e]/10 group-[.toaster]:text-[#7a9e7e] group-[.toaster]:border-[#7a9e7e]/30",
          error: "group-[.toaster]:bg-[#a05a50]/10 group-[.toaster]:text-[#a05a50] group-[.toaster]:border-[#a05a50]/30",
          warning: "group-[.toaster]:bg-[#b8956a]/10 group-[.toaster]:text-[#b8956a] group-[.toaster]:border-[#b8956a]/30",
          info: "group-[.toaster]:bg-[#3a3530]/50 group-[.toaster]:text-foreground group-[.toaster]:border-[#8c8279]/30",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
