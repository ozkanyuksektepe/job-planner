import { useEffect } from 'react'
import { isTypingTarget, openOverlay } from '../lib/palette'

/** ⌘K / Ctrl+K anywhere, or "/" outside text fields, opens the command palette; "?" lists the shortcuts. */
export default function GlobalShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        openOverlay('palette')
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      if (e.key === '/') {
        e.preventDefault()
        openOverlay('palette')
      } else if (e.key === '?') {
        e.preventDefault()
        openOverlay('shortcuts')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return null
}
