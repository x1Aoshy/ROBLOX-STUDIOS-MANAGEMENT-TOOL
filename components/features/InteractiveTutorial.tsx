"use client"

import { useEffect, useRef } from "react"
import { driver, type Driver, type DriveStep } from "driver.js"
import "driver.js/dist/driver.css"

interface InteractiveTutorialProps {
  role: "Developer" | "Tester"
  onClose: () => void
  /** Lets the host page switch tabs so highlighted elements get mounted. */
  onNavigateToTab?: (tab: string) => void
}

/** Polls for a selector until it exists or the timeout (~1.5s) elapses. */
function waitForElement(selector: string, timeout = 1500): Promise<Element | null> {
  return new Promise(resolve => {
    const started = Date.now()
    const poll = () => {
      const el = document.querySelector(selector)
      if (el) return resolve(el)
      if (Date.now() - started >= timeout) return resolve(null)
      setTimeout(poll, 100)
    }
    poll()
  })
}

export function InteractiveTutorial({ role, onClose, onNavigateToTab }: InteractiveTutorialProps) {
  const onCloseRef = useRef(onClose)
  const onNavigateRef = useRef(onNavigateToTab)
  onCloseRef.current = onClose
  onNavigateRef.current = onNavigateToTab

  useEffect(() => {
    let finished = false
    // Whether the tour itself opened the bug-creation modal (Tester flow).
    let openedBugModal = false

    const closeBugModalIfOpened = () => {
      if (!openedBugModal) return
      openedBugModal = false
      // The Cancel button is the first button in the same footer as Submit.
      const submitBtn = document.getElementById("tour-submit-bug-btn")
      const cancelBtn = submitBtn?.parentElement?.querySelector<HTMLButtonElement>("button")
      if (cancelBtn && cancelBtn !== submitBtn) cancelBtn.click()
    }

    const finish = () => {
      if (finished) return
      finished = true
      localStorage.setItem("tutorial_completed", "true")
      closeBugModalIfOpened()
      onCloseRef.current()
    }

    /**
     * Advances to the next step once `selector` is in the DOM, running
     * `prepare` first (tab switch / modal open) when the element is missing.
     * If the element never shows up, we advance anyway and let driver.js
     * render its floating popover as a fallback.
     */
    const advanceWhenReady = (selector: string, prepare?: () => void) => {
      if (!document.querySelector(selector)) prepare?.()
      waitForElement(selector).then(() => {
        if (driverObj.isActive()) driverObj.moveNext()
      })
    }

    const testerSteps: DriveStep[] = [
      {
        popover: {
          title: "Welcome to the Tester Center",
          description:
            "This quick tour shows you how to file bug reports. We will take you to the Tester Center section — you can also reach it any time from the sidebar.",
          onNextClick: () => {
            onNavigateRef.current?.("tester_center")
            advanceWhenReady("#tour-report-bug-btn")
          },
        },
      },
      {
        element: "#tour-report-bug-btn",
        popover: {
          title: "Report a bug",
          description:
            "Use this button in the Bug Queues sidebar to open the incident report form with severity, repro steps and evidence uploads.",
          side: "bottom",
          align: "start",
          onNextClick: () => {
            advanceWhenReady("#tour-submit-bug-btn", () => {
              const reportBtn = document.getElementById("tour-report-bug-btn")
              if (reportBtn) {
                reportBtn.click()
                openedBugModal = true
              }
            })
          },
        },
      },
      {
        element: "#tour-submit-bug-btn",
        popover: {
          title: "Submit your report",
          description:
            "Once the form is filled in, hit Submit to send the report straight to the developer queue.",
          side: "top",
          align: "end",
        },
      },
    ]

    const developerSteps: DriveStep[] = [
      {
        popover: {
          title: "Welcome to the Task Board",
          description:
            "This quick tour shows you how to work on tasks. We will take you to the Task Management section — you can also reach it any time from the sidebar.",
          onNextClick: () => {
            onNavigateRef.current?.("tasks")
            advanceWhenReady("#tour-start-task-btn")
          },
        },
      },
      {
        element: "#tour-start-task-btn",
        popover: {
          title: "Claim a task",
          description:
            "Open an unassigned ticket and press Claim to take it on. Its status updates for the whole team in real time.",
          side: "bottom",
          align: "end",
        },
      },
      {
        element: "#tour-upload-proof-btn",
        popover: {
          title: "Upload your proof",
          description:
            "Attach Roblox Studio builds (.rbxm) or gameplay evidence from the ticket composer so testers can verify your fix.",
          side: "top",
          align: "start",
        },
      },
    ]

    const driverObj: Driver = driver({
      steps: role === "Tester" ? testerSteps : developerSteps,
      overlayColor: "#000",
      overlayOpacity: 0.7,
      popoverClass: "devhub-tour-popover",
      showProgress: true,
      allowClose: true,
      showButtons: ["next", "previous", "close"],
      nextBtnText: "Next",
      prevBtnText: "Previous",
      doneBtnText: "Done",
      onPopoverRender: popover => {
        // The built-in close button doubles as Skip: keep it accessible.
        popover.closeButton.setAttribute("aria-label", "Skip tutorial")
        // Visible Skip button on every step's footer.
        const skipBtn = document.createElement("button")
        skipBtn.type = "button"
        skipBtn.textContent = "Skip"
        skipBtn.setAttribute("aria-label", "Skip tutorial")
        skipBtn.className = "driver-popover-skip-btn"
        skipBtn.addEventListener("click", () => driverObj.destroy())
        popover.footerButtons.prepend(skipBtn)
      },
      onDestroyed: () => {
        finish()
      },
    })

    driverObj.drive()

    return () => {
      // Mark finished first so unmount doesn't loop back through onClose.
      finished = true
      if (driverObj.isActive()) driverObj.destroy()
    }
  }, [role])

  return null
}
