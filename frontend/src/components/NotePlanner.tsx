import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { CalendarCheck, Plus } from 'lucide-react'
import { addDays, formatShortDate, parseKey, relativeDayLabel, toKey, todayKey } from '../lib/dates'
import { useAddTasks, useTasks, useUndatedTasks } from '../lib/hooks'
import { plainText } from '../lib/markdown'
import { linesToTitles, toTask } from '../lib/noteTasks'
import { fold } from '../lib/search'
import { toast } from '../lib/toast'
import { taskHref } from './CommandPalette'
import DateInput from './DateInput'
import { cn } from './ui'

type ItemAction = (text: string, done: boolean) => ReactNode

const dayLabel = (day: string | null) => {
  if (!day) return 'Sonra'
  const d = parseKey(day)!
  return relativeDayLabel(d) ?? formatShortDate(d)
}

const addedTo = (day: string | null) => {
  if (!day) return 'Sonraya eklendi'
  const label = dayLabel(day)
  return label === 'Bugün' ? 'Bugüne eklendi' : label === 'Yarın' ? 'Yarına eklendi' : `Eklendi: ${label}`
}

/**
 * Makes tasks out of a rendered note without leaving it: list items get a + (given to
 * renderMarkdown as itemAction), and selected text opens a small box to pick the day, one task
 * per selected line. An item whose task is already planned shows a mark instead of the +.
 */
export default function NotePlanner({
  projectId = null,
  day,
  children,
}: {
  projectId?: number | null
  /** The day the note belongs to where it is shown on that day's page; + adds there unless it is past. */
  day?: string
  children: (itemAction: ItemAction) => ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const addTasks = useAddTasks()
  const busy = useRef(false)

  const today = todayKey()
  const now = parseKey(today)!
  const target = day && day > today ? day : today
  const { data: dated } = useTasks({ from: toKey(addDays(now, -28)), to: toKey(addDays(now, 28)) })
  const { data: undated } = useUndatedTasks()
  const planned = useMemo(() => {
    const m = new Map<string, string | null>()
    for (const t of [...(undated ?? []), ...(dated ?? [])]) if (t.status !== 'cancelled') m.set(fold(t.title), t.plan_date)
    return m
  }, [dated, undated])

  const add = async (lines: string[], to: string | null) => {
    if (busy.current || lines.length === 0) return
    busy.current = true
    try {
      const { created, error, undo } = await addTasks(
        lines.map((l) => ({ ...toTask(l), plan_date: to, project_id: projectId })),
      )
      if (created.length > 0) {
        toast({
          message: created.length === 1 ? addedTo(to) : `${created.length} görev · ${addedTo(to)}`,
          undo,
          action: {
            label: 'Aç',
            onClick: () => navigate(created.length === 1 ? taskHref(created[0]) : to ? `/gun/${to}` : '/sonra'),
          },
        })
      }
      if (error) toast({ message: `Görev eklenemedi: ${error.message}` })
    } finally {
      busy.current = false
    }
  }

  const itemAction: ItemAction = (text, done) => {
    const title = plainText(text)
    if (!title) return null
    const task = toTask(title).title
    if (planned.has(fold(task))) {
      const where = `Planda: ${dayLabel(planned.get(fold(task)) ?? null)}`
      return (
        <span className="md-planned" title={where}>
          <CalendarCheck className="size-3.5" role="img" aria-label={where} />
        </span>
      )
    }
    if (done) return null
    const name = dayLabel(target)
    const label = name === 'Bugün' ? 'Bugüne ekle' : name === 'Yarın' ? 'Yarına ekle' : `Plana ekle: ${name}`
    return (
      <button
        type="button"
        className="md-add"
        title={label}
        aria-label={`${label}: ${title}`}
        onClick={(e) => {
          e.stopPropagation()
          add([title], target)
        }}
      >
        <Plus className="size-3.5" />
      </button>
    )
  }

  return (
    <div ref={box}>
      {children(itemAction)}
      <SelectionBox container={box} today={today} day={target} onPick={add} />
    </div>
  )
}

type Picked = { lines: string[]; x: number; top: number; bottom: number }

function SelectionBox({
  container,
  today,
  day,
  onPick,
}: {
  container: React.RefObject<HTMLDivElement | null>
  today: string
  day: string
  onPick: (lines: string[], day: string | null) => void
}) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const pop = useRef<HTMLDivElement>(null)
  const open = picked !== null

  const read = useCallback((pointerX?: number) => {
    const sel = window.getSelection()
    const root = container.current
    // While the note is being typed in, a selection is for editing.
    if (!sel || sel.isCollapsed || !root || document.activeElement?.matches('textarea, input:not([type=checkbox])'))
      return setPicked(null)
    if (!root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) return setPicked(null)
    const lines = linesToTitles(sel.toString())
    if (lines.length === 0) return setPicked(null)
    const r = sel.getRangeAt(0).getBoundingClientRect()
    setPicked({ lines, x: pointerX ?? r.left + r.width / 2, top: r.top, bottom: r.bottom })
  }, [container])

  useEffect(() => {
    const inside = (t: EventTarget | null) => t instanceof Node && !!pop.current?.contains(t)
    let timer: ReturnType<typeof setTimeout>
    // A click on selected text clears the selection only after the pointer is up.
    const onUp = (e: PointerEvent) => {
      if (inside(e.target)) return
      clearTimeout(timer)
      timer = setTimeout(() => read(e.clientX))
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (!inside(e.target) && (e.shiftKey || e.key === 'Shift')) read()
    }
    document.addEventListener('pointerup', onUp)
    document.addEventListener('keyup', onKeyUp)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('keyup', onKeyUp)
    }
  }, [read])

  useEffect(() => {
    if (!open) return
    const close = () => setPicked(null)
    const onDown = (e: PointerEvent) => {
      if (!pop.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      window.getSelection()?.removeAllRanges()
      close()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  if (!picked) return null

  const pick = (to: string | null) => {
    onPick(picked.lines, to)
    window.getSelection()?.removeAllRanges()
    setPicked(null)
  }
  const tomorrow = toKey(addDays(parseKey(today)!, 1))
  const above = picked.top > 64
  const half = 190
  const x = Math.max(half + 8, Math.min(picked.x, window.innerWidth - half - 8))
  const button = 'h-7 rounded-md px-2 font-medium whitespace-nowrap text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'

  return createPortal(
    <div
      ref={pop}
      role="group"
      aria-label="Seçileni plana ekle"
      // Pressing a button must not clear the selection.
      onMouseDown={(e) => !(e.target as Element).closest('input') && e.preventDefault()}
      // Portal events bubble through React to the note, which would open for editing.
      onClick={(e) => e.stopPropagation()}
      style={{
        left: window.innerWidth < 2 * half + 16 ? 8 : x,
        ...(above
          ? { bottom: window.innerHeight - picked.top + 8 }
          : { top: Math.min(picked.bottom + 8, window.innerHeight - 56) }),
      }}
      className={cn(
        'fixed z-40 flex max-w-[calc(100vw-1rem)] flex-wrap items-center gap-0.5 rounded-xl border border-zinc-200 bg-white p-1 text-xs shadow-pop',
        window.innerWidth >= 2 * half + 16 && '-translate-x-1/2',
      )}
    >
      <span className="px-2 text-zinc-400">{picked.lines.length > 1 ? `${picked.lines.length} görev` : 'Plana ekle'}</span>
      <button type="button" className={button} onClick={() => pick(today)}>
        Bugüne
      </button>
      <button type="button" className={button} onClick={() => pick(tomorrow)}>
        Yarına
      </button>
      {day > tomorrow && (
        <button type="button" className={button} onClick={() => pick(day)}>
          {dayLabel(day)}
        </button>
      )}
      <button type="button" className={button} onClick={() => pick(null)}>
        Sonraya
      </button>
      <DateInput
        value={null}
        onSave={pick}
        saveOnBlur={false}
        title="Başka bir güne ekle"
        className="h-7 rounded-md bg-transparent px-1.5 text-zinc-600 outline-none hover:bg-zinc-100 focus:bg-zinc-100"
      />
    </div>,
    document.body,
  )
}
