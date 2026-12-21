import { useSyncExternalStore } from 'react'

// A tiny toast store: short messages at the bottom of the screen, optionally with
// an undo button. Rendered by components/Toaster.tsx.

export type Toast = {
  id: number
  message: string
  undo?: () => void
  /** Another button, e.g. "Aç" to go to what was just made; pressing it closes the toast. */
  action?: { label: string; onClick: () => void }
  /** Runs when the toast goes away without undo being pressed. */
  onExpire?: () => void
  /** How long it stays, in ms (default 5 s). */
  duration?: number
}

const DURATION = 5000

let toasts: Toast[] = []
let nextId = 1
const timers = new Map<number, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(t: Omit<Toast, 'id'>): number {
  const id = nextId++
  // Keep the stack short; older toasts expire (their pending work still runs).
  while (toasts.length >= 3) expire(toasts[0].id)
  toasts = [...toasts, { ...t, id }]
  timers.set(
    id,
    setTimeout(() => expire(id), t.duration ?? DURATION),
  )
  emit()
  return id
}

function remove(id: number): Toast | undefined {
  const t = toasts.find((x) => x.id === id)
  clearTimeout(timers.get(id))
  timers.delete(id)
  toasts = toasts.filter((x) => x.id !== id)
  emit()
  return t
}

/** Closes a toast as if its time ran out. */
export function expire(id: number) {
  remove(id)?.onExpire?.()
}

/** Presses a toast's action button. */
export function act(id: number) {
  remove(id)?.action?.onClick()
}

/** Presses a toast's undo. */
export function undo(id: number) {
  remove(id)?.undo?.()
}

/** Pauses/resumes the timer while the pointer is over a toast. */
export function hold(id: number, paused: boolean) {
  clearTimeout(timers.get(id))
  const t = toasts.find((x) => x.id === id)
  if (!paused && t) timers.set(id, setTimeout(() => expire(id), t.duration ?? DURATION))
}

/** Runs every pending onExpire now (e.g. when the page is closing). */
export function flushToasts() {
  for (const t of toasts) expire(t.id)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useToasts() {
  return useSyncExternalStore(subscribe, () => toasts)
}
