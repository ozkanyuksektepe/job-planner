import { useSyncExternalStore } from 'react'

// Light/dark theme: a `dark` class on <html>, saved in localStorage.
// With nothing saved the system preference is used (index.html applies it before first paint).
export type Theme = 'light' | 'dark'

const KEY = 'jobplanner.theme'
const listeners = new Set<() => void>()

function current(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function setTheme(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark')
  try {
    localStorage.setItem(KEY, t)
  } catch {
    // storage unavailable: the choice lasts until reload
  }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useTheme(): [Theme, (t: Theme) => void] {
  return [useSyncExternalStore(subscribe, current), setTheme]
}
