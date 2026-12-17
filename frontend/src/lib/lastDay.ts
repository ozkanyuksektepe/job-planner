import { todayKey } from './dates'

// The day page last opened in this tab, so "Günün planı" in the menu returns to it
// from other pages. Kept per tab (sessionStorage) and forgotten when the date
// changes, so a new day starts on today again.
const KEY = 'jobplanner.lastDay'

type Stored = { day: string; on: string }

export function rememberDay(day: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ day, on: todayKey() } satisfies Stored))
  } catch {
    // storage unavailable: fall back to today
  }
}

export function lastDay(): string {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Stored | null
    if (s && s.on === todayKey() && /^\d{4}-\d{2}-\d{2}$/.test(s.day)) return s.day
  } catch {
    // ignore bad data
  }
  return todayKey()
}
