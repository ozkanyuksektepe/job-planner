import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import type { TaskStatus } from '../lib/api'
import { STATUS_DOT, STATUS_LABEL, STATUS_ORDER } from '../lib/tasks'
import { cn } from './ui'

type Props = {
  status: TaskStatus
  onChange: (s: TaskStatus) => void
  /** Told when the menu opens/closes, so the row can sit above its neighbours. */
  onOpenChange?: (open: boolean) => void
  className?: string
}

/** The status label in a task row; clicking it opens a menu to pick any status. */
export default function StatusMenu({ status, onChange, onOpenChange, className }: Props) {
  const [open, setOpenState] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])

  const setOpen = (v: boolean) => {
    setOpenState(v)
    onOpenChange?.(v)
  }

  // Close on a click outside; focus the current status when opening.
  useEffect(() => {
    if (!open) return
    items.current[STATUS_ORDER.indexOf(status)]?.focus()
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const pick = (s: TaskStatus) => {
    setOpen(false)
    if (s !== status) onChange(s)
  }

  return (
    <div
      ref={root}
      className={cn('relative', className)}
      onKeyDown={(e) => {
        if (!open) return
        if (e.key === 'Escape') {
          e.stopPropagation()
          setOpen(false)
          root.current?.querySelector<HTMLButtonElement>('button')?.focus()
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          e.stopPropagation()
          const i = items.current.indexOf(document.activeElement as HTMLButtonElement)
          const n = STATUS_ORDER.length
          items.current[(i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n]?.focus()
        }
      }}
    >
      <button
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Durumu değiştir"
        className={cn(
          'flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900',
          open && 'bg-zinc-100 text-zinc-900',
        )}
      >
        <span className={cn('size-1.5 rounded-full', STATUS_DOT[status])} />
        {STATUS_LABEL[status]}
        <ChevronDown className="size-3 text-zinc-400" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Durum"
          className="absolute top-full right-0 z-30 mt-1 w-44 rounded-lg border border-zinc-200/80 bg-white p-1 shadow-pop"
        >
          {STATUS_ORDER.map((s, i) => (
            <button
              key={s}
              ref={(el) => {
                items.current[i] = el
              }}
              role="menuitemradio"
              aria-checked={s === status}
              onClick={() => pick(s)}
              className={cn(
                'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] outline-none hover:bg-zinc-100 focus-visible:bg-zinc-100',
                s === status ? 'font-medium text-zinc-900' : 'text-zinc-600',
              )}
            >
              <span className={cn('size-2 rounded-full', STATUS_DOT[s])} />
              <span className="flex-1">{STATUS_LABEL[s]}</span>
              {s === status && <Check className="size-3.5 text-zinc-500" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
