'use client'
import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { saveMode, syncMode } from '@/lib/color-mode'

export function useDarkMode() {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const update = () => setDark(syncMode())
    update()
    document.addEventListener('visibilitychange', update)
    const events = ['gb-mode-change', 'pageshow', 'focus', 'storage']
    for (const event of events) window.addEventListener(event, update)
    const store = 'cookieStore' in window ? (window.cookieStore as EventTarget) : null
    store?.addEventListener('change', update)
    return () => {
      for (const event of events) window.removeEventListener(event, update)
      document.removeEventListener('visibilitychange', update)
      store?.removeEventListener('change', update)
    }
  }, [])
  return dark
}
export function ThemeToggle({
  className = '',
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  const dark = useDarkMode()
  const hint = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      className={'gb-mode-toggle ' + className}
      data-compact={compact || undefined}
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={hint}
      onClick={() => saveMode(!document.documentElement.classList.contains('dark'))}
    >
      <Moon className="gb-mode-moon" size={17} aria-hidden="true" />
      <Sun className="gb-mode-sun" size={17} aria-hidden="true" />
      {!compact && (
        <>
          <span>Dark mode</span>
          <span aria-hidden="true" className="gb-mode-track" />
        </>
      )}
    </button>
  )
}
