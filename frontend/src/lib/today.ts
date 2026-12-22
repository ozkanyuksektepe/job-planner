import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { QUICK_ADD_ID } from '../components/QuickAdd'
import { formatShortDate, parseKey, todayKey } from './dates'
import { toast } from './toast'

const CHECK_MS = 20_000

// Timers sleep with the computer (and may in a covered window), so coming back checks too.
function subscribe(check: () => void) {
  const id = setInterval(check, CHECK_MS)
  window.addEventListener('focus', check)
  document.addEventListener('visibilitychange', check)
  return () => {
    clearInterval(id)
    window.removeEventListener('focus', check)
    document.removeEventListener('visibilitychange', check)
  }
}

/** Today's key; re-renders the component when the day changes while the app is open. */
export const useToday = () => useSyncExternalStore(subscribe, todayKey)

/** Not used for this long: nobody is in the middle of something on the page. */
const IDLE_MS = 5 * 60_000

/** Whether the page holds text or a dialog that moving to another day would lose. */
function busy(): boolean {
  const hasText = (el: Element | null) =>
    (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value.trim() !== ''
  return (
    !!document.querySelector('dialog[open]') ||
    hasText(document.activeElement) ||
    hasText(document.getElementById(QUICK_ADD_ID))
  )
}

/**
 * Refreshes the data when a new day starts. The page of the day that was today moves on to the
 * new one if the app was left alone; someone still working on it gets a button for that instead.
 */
export function useNewDay(today: string) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const shown = useRef(today)
  const lastUsed = useRef(Date.now())

  useEffect(() => {
    const used = () => (lastUsed.current = Date.now())
    window.addEventListener('pointerdown', used, true)
    window.addEventListener('keydown', used, true)
    return () => {
      window.removeEventListener('pointerdown', used, true)
      window.removeEventListener('keydown', used, true)
    }
  }, [])

  useEffect(() => {
    const before = shown.current
    if (before === today) return
    shown.current = today
    void qc.invalidateQueries()
    if (pathname !== `/gun/${before}`) return
    if (Date.now() - lastUsed.current >= IDLE_MS && !busy()) navigate(`/gun/${today}`, { replace: true })
    else
      toast({
        message: `Yeni gün başladı: ${formatShortDate(parseKey(today)!)}`,
        action: { label: 'Bugüne git', onClick: () => navigate(`/gun/${today}`) },
        duration: 60_000,
      })
  }, [today, pathname, navigate, qc])
}
