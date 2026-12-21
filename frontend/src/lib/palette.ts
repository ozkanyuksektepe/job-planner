import { useSyncExternalStore } from 'react'

// Which global overlay is open: the command palette (⌘K) or the keyboard shortcut list (?).
export type Overlay = 'palette' | 'shortcuts' | null

let current: Overlay = null
const listeners = new Set<() => void>()

export function openOverlay(o: Overlay) {
  current = o
  listeners.forEach((l) => l())
}

export const closeOverlay = () => openOverlay(null)

export function useOverlay(): Overlay {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}

/** True when a key press belongs to a text field, an open dialog or a drag handle, not to page shortcuts. */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof Element)) return !!document.querySelector('dialog[open]')
  return !!t.closest('input, textarea, select, [contenteditable], dialog, [aria-roledescription="sortable"]') ||
    !!document.querySelector('dialog[open]')
}
