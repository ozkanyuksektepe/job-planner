import { useEffect } from 'react'
import { Undo2, X } from 'lucide-react'
import { act, expire, flushToasts, hold, undo, useToasts } from '../lib/toast'

/** Bottom-center stack of toasts; mount once. */
export default function Toaster() {
  const toasts = useToasts()

  // Pending work (e.g. a delete waiting for its undo window) must not be lost on close.
  useEffect(() => {
    window.addEventListener('pagehide', flushToasts)
    return () => window.removeEventListener('pagehide', flushToasts)
  }, [])

  return (
    <div
      aria-live="polite"
      className="toaster pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          onPointerEnter={() => hold(t.id, true)}
          onPointerLeave={() => hold(t.id, false)}
          className="toast-in pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-zinc-900 py-2 pr-2 pl-4 text-sm text-white shadow-pop"
        >
          <span className="min-w-0 truncate">{t.message}</span>
          {t.action && (
            <button
              onClick={() => act(t.id)}
              className="flex h-7 shrink-0 items-center rounded-lg px-2.5 text-[13px] font-semibold text-indigo-300 hover:bg-white/10 dark:text-indigo-600"
            >
              {t.action.label}
            </button>
          )}
          {t.undo && (
            <button
              onClick={() => undo(t.id)}
              className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-indigo-300 hover:bg-white/10 dark:text-indigo-600"
            >
              <Undo2 className="size-3.5" />
              Geri al
            </button>
          )}
          <button
            onClick={() => expire(t.id)}
            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
            aria-label="Kapat"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}
