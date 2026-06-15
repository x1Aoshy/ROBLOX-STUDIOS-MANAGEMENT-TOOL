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

type MobileView = "queues" | "list" | "detail"

/**
 * On mobile the queue components mount one column at a time, so an element a
 * step wants to spotlight may live in a column that isn't rendered. We ask the
 * active queue component (TicketQueue / BugTicketQueue) to switch to the column
 * that holds it. Harmless on desktop, where all columns render at once.
 */
function requestMobileView(view: MobileView) {
  window.dispatchEvent(new CustomEvent("devhub:tour-mobile-view", { detail: { view } }))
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

    /**
     * Step lifecycle helper for mobile: switch to the column that holds the
     * step's element, then re-anchor the spotlight once it mounts (the column
     * swap is an async React state update, so the element isn't there on the
     * synchronous highlight pass). If it never mounts, driver.js keeps its
     * centered fallback popover — a clean degrade, never a broken spotlight.
     */
    const highlightInView = (view: MobileView, selector: string) => () => {
      requestMobileView(view)
      if (document.querySelector(selector)) return
      waitForElement(selector).then(el => {
        if (el && driverObj.isActive()) driverObj.refresh()
      })
    }

    // ---- TESTER FLOW: the QA cycle, step by step ----
    const testerSteps: DriveStep[] = [
      {
        popover: {
          title: "Welcome to the Tester Center",
          description:
            "This is where you verify fixes and file bug reports. We'll walk through the QA cycle on an example ticket — nothing you do here is saved. Let's open the Tester Center.",
          onNextClick: () => {
            onNavigateRef.current?.("tester_center")
            // The first spotlight lives in the list column (mobile).
            requestMobileView("list")
            advanceWhenReady("#tour-bug-row")
          },
        },
      },
      {
        element: "#tour-bug-row",
        popover: {
          title: "Accessing a ticket",
          description:
            "Each row in the queue is a bug report. The dot shows severity, and the label shows its status. Click a row to open the full report, its evidence and its timeline. We've opened an example one for you.",
          side: "right",
          align: "start",
          onNextClick: () => {
            // Opening the row moves mobile to the detail column on its own.
            advanceWhenReady("#tour-verify-pass-btn", () => {
              document.getElementById("tour-bug-row")?.click()
            })
          },
        },
        onHighlightStarted: highlightInView("list", "#tour-bug-row"),
      },
      {
        element: "#tour-verify-pass-btn",
        popover: {
          title: "Understanding the statuses",
          description:
            "Bugs move through: New → In Progress → Fixed Pending to test → Verified Fixed. This example sits at \"Fixed Pending to test\" — a developer believes it's fixed and is waiting on you to confirm it actually is.",
          side: "bottom",
          align: "end",
        },
        onHighlightStarted: highlightInView("detail", "#tour-verify-pass-btn"),
      },
      {
        element: "#tour-verify-pass-btn",
        popover: {
          title: "Pass — confirm the fix",
          description:
            "Reproduce the original steps. If the bug is gone, press Pass (Confirm). Once enough testers agree, the report is marked Verified Fixed and closed.",
          side: "bottom",
          align: "end",
        },
        onHighlightStarted: highlightInView("detail", "#tour-verify-pass-btn"),
      },
      {
        element: "#tour-verify-fail-btn",
        popover: {
          title: "Fail — send it back",
          description:
            "If the bug still happens, press Fail (Deny) and describe what's still broken. That reopens the report and bounces it back to the developer.",
          side: "bottom",
          align: "end",
          onNextClick: () => {
            // The report button lives in the queues column on mobile.
            requestMobileView("queues")
            advanceWhenReady("#tour-report-bug-btn")
          },
        },
        onHighlightStarted: highlightInView("detail", "#tour-verify-fail-btn"),
      },
      {
        element: "#tour-report-bug-btn",
        popover: {
          title: "Report a new bug",
          description:
            "Found something new? Use this button to open the report form, where you set severity, platform, repro steps and attach evidence.",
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
        onHighlightStarted: highlightInView("queues", "#tour-report-bug-btn"),
      },
      {
        element: "#tour-submit-bug-btn",
        popover: {
          title: "Submit your report",
          description:
            "Once the form is filled in, hit Submit to send the report straight to the developer queue as a New bug. That's the full QA cycle — you're ready.",
          side: "top",
          align: "end",
        },
      },
    ]

    // ---- DEVELOPER FLOW: practice on a demo task ----
    const developerSteps: DriveStep[] = [
      {
        popover: {
          title: "Welcome to the Task Board",
          description:
            "This is where you pick up and deliver assigned work. We'll practice the flow on an example task — nothing here is saved. Let's open Task Management.",
          onNextClick: () => {
            onNavigateRef.current?.("tasks")
            // The demo task auto-opens; its controls live in the detail column.
            requestMobileView("detail")
            advanceWhenReady("#tour-start-task-btn")
          },
        },
      },
      {
        element: "#tour-start-task-btn",
        popover: {
          title: "Claim / start the task",
          description:
            "We've opened an example task for you. Open an assigned ticket and press Claim to start working on it — its status flips to Open and the whole team sees it in real time.",
          side: "bottom",
          align: "end",
        },
        onHighlightStarted: highlightInView("detail", "#tour-start-task-btn"),
      },
      {
        element: "#tour-upload-proof-btn",
        popover: {
          title: "Upload your progress",
          description:
            "As you work, attach your progress here — Roblox Studio builds (.rbxm) or gameplay clips. You can also drop a message in the same bar to keep the team updated.",
          side: "top",
          align: "start",
        },
        onHighlightStarted: highlightInView("detail", "#tour-upload-proof-btn"),
      },
      {
        element: "#tour-upload-proof-btn",
        popover: {
          title: "Send it to review",
          description:
            "When the work is ready, set the ticket's status to \"Waiting Approval\" using the status selector at the top of the ticket. It then moves to review for a tester or admin to sign off. That's the loop — claim, build, upload, review.",
          side: "top",
          align: "start",
        },
        onHighlightStarted: highlightInView("detail", "#tour-upload-proof-btn"),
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
