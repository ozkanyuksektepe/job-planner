import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** ⌘K / Ctrl+K anywhere, or "/" outside text fields, opens search. */
export default function GlobalShortcuts() {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
      const cmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'
      const slash = e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey
      if (!cmdK && !slash) return
      e.preventDefault()
      if (pathname === '/ara') document.getElementById('search-input')?.focus()
      else navigate('/ara')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, pathname])

  return null
}
