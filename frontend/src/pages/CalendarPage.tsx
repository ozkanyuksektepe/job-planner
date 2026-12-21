import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarOff,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Flag,
  FolderKanban,
  Inbox,
  ListChecks,
  NotebookPen,
  Plus,
  Repeat2,
  Search,
  X,
} from 'lucide-react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useCalendar, useDraftTasks, useProjects, useTasks, useUpdateWithUndo } from '../lib/hooks'
import type { Project, Task } from '../lib/api'
import {
  WEEKDAY_SHORT,
  addDays,
  addMonths,
  formatLongDate,
  formatShortDate,
  formatWeekday,
  parseKey,
  isWeekend,
  monthGrid,
  parseMonthKey,
  startOfWeek,
  toKey,
  toMonthKey,
  todayKey,
} from '../lib/dates'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import QuickAdd from '../components/QuickAdd'
import { cn, Kbd } from '../components/ui'
import { PRIORITY_COLOR, PRIORITY_LABEL, STATUS_DOT, STATUS_LABEL, isClosed } from '../lib/tasks'
import { formatDuration, formatHours, totalEstimate } from '../lib/time'

const monthNameFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long' })

type View = 'month' | 'week'
const VIEW_KEY = 'jobplanner.calendarView'
const LATER_KEY = 'jobplanner.calendarLater'

/** "14 – 20 Aralık" or "28 Aralık – 3 Ocak" */
function weekTitle(monday: Date): string {
  const sunday = addDays(monday, 6)
  return monday.getMonth() === sunday.getMonth()
    ? `${monday.getDate()} – ${sunday.getDate()} ${monthNameFmt.format(sunday)}`
    : `${monday.getDate()} ${monthNameFmt.format(monday)} – ${sunday.getDate()} ${monthNameFmt.format(sunday)}`
}

export default function CalendarPage() {
  const [params, setParams] = useSearchParams()

  const today = todayKey()
  // The view comes from the URL (?ay= month, ?hafta= week); without either, the last one used.
  const [savedView, setSavedView] = useState<View>(() =>
    localStorage.getItem(VIEW_KEY) === 'week' ? 'week' : 'month',
  )
  const view: View = params.has('hafta') ? 'week' : params.has('ay') ? 'month' : savedView

  const month = parseMonthKey(params.get('ay')) ?? addMonths(new Date(), 0)
  const monthKey = toMonthKey(month)
  const week = startOfWeek(parseKey(params.get('hafta')) ?? new Date())
  const weekKey = toKey(week)
  const thisWeekKey = toKey(startOfWeek(new Date()))
  const isCurrent = view === 'month' ? monthKey === today.slice(0, 7) : weekKey === thisWeekKey

  const days = useMemo(
    () =>
      view === 'month'
        ? monthGrid(parseMonthKey(monthKey)!)
        : Array.from({ length: 7 }, (_, i) => addDays(parseKey(weekKey)!, i)),
    [view, monthKey, weekKey],
  )
  const from = toKey(days[0])
  const to = toKey(days[days.length - 1])

  const { data: summary } = useCalendar(from, to)
  const { data: drafts } = useDraftTasks()
  const byDate = useMemo(() => new Map(summary?.map((s) => [s.date, s])), [summary])
  const { data: rangeTasks } = useTasks({ from, to })
  const { data: projects } = useProjects()
  const tasksByDate = useMemo(() => {
    const m = new Map<string, Task[]>()
    for (const t of rangeTasks ?? []) {
      if (t.status === 'cancelled' || !t.plan_date) continue
      m.set(t.plan_date, [...(m.get(t.plan_date) ?? []), t])
    }
    return m
  }, [rangeTasks])
  const colorOf = useMemo(() => {
    const m = new Map(projects?.map((p) => [p.id, p.color]))
    return (t: Task) => (t.project_id != null ? m.get(t.project_id) : undefined) ?? NO_PROJECT_COLOR
  }, [projects])
  // Active projects due on each day: a small flag in the project's color.
  const dueByDate = useMemo(() => {
    const m = new Map<string, Project[]>()
    for (const p of projects ?? []) {
      if (p.archived || !p.due_date) continue
      m.set(p.due_date, [...(m.get(p.due_date) ?? []), p])
    }
    return m
  }, [projects])
  const projectName = useMemo(() => {
    const m = new Map(projects?.map((p) => [p.id, p.name]))
    return (t: Task) => (t.project_id != null ? m.get(t.project_id) : undefined)
  }, [projects])

  // Dragging a task label onto another day moves the task there (with undo).
  const updateWithUndo = useUpdateWithUndo()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [dragging, setDragging] = useState<{ task: Task; width: number } | null>(null)
  const justDropped = useRef(false)
  // The pointer is released over a day link: the click that follows must not open it.
  // dnd-kit stops that click's propagation (so React never sees it) but not its default,
  // which would reload the page on the link; a window listener added before any drag runs first.
  useEffect(() => {
    const block = (e: MouseEvent) => {
      if (justDropped.current) e.preventDefault()
    }
    window.addEventListener('click', block, true)
    return () => window.removeEventListener('click', block, true)
  }, [])
  const endDrag = () => {
    setDragging(null)
    setTimeout(() => (justDropped.current = false), 50)
  }
  const onDragStart = (e: DragStartEvent) => {
    justDropped.current = true
    const task = e.active.data.current?.task as Task | undefined
    if (task) setDragging({ task, width: e.active.rect.current.initial?.width ?? 120 })
  }
  const onDragEnd = (e: DragEndEvent) => {
    endDrag()
    const task = e.active.data.current?.task as Task | undefined
    const to = e.over?.id
    if (!task || typeof to !== 'string' || to === task.plan_date) return
    updateWithUndo(
      [task],
      { plan_date: to },
      `${task.plan_date ? 'Taşındı' : 'Planlandı'}: ${formatShortDate(parseKey(to)!)}`,
    )
  }

  // "Sonra" panel: undated open tasks to drag onto a day (wide screens).
  const { data: undated } = useTasks({ undated: true })
  const later = useMemo(() => (undated ?? []).filter((t) => !isClosed(t.status)), [undated])
  const [laterOpen, setLaterOpenState] = useState(() => localStorage.getItem(LATER_KEY) === '1')
  const setLaterOpen = (v: boolean) => {
    setLaterOpenState(v)
    localStorage.setItem(LATER_KEY, v ? '1' : '0')
  }

  // "+" on a day opens a small add box next to it; N opens it for today.
  const [adding, setAdding] = useState<{ key: string; rect: DOMRect } | null>(null)
  const openAdd = (key: string) => {
    const cell = document.querySelector(`[data-day="${key}"]`)
    if (cell) setAdding({ key, rect: cell.getBoundingClientRect() })
  }
  // N from another month/week first switches to today's, then opens once its cell is rendered.
  const [addToday, setAddToday] = useState(false)
  useEffect(() => {
    if (!addToday) return
    setAddToday(false)
    openAdd(today)
  }, [addToday, today])

  // The current period keeps a clean URL; others are kept in it so back/forward and reloads work.
  const show = (v: View, d: Date) => {
    if (v !== savedView) {
      localStorage.setItem(VIEW_KEY, v)
      setSavedView(v)
    }
    const key = v === 'month' ? toMonthKey(d) : toKey(startOfWeek(d))
    const current = v === 'month' ? today.slice(0, 7) : thisWeekKey
    setParams(key === current ? {} : v === 'month' ? { ay: key } : { hafta: key }, { replace: true })
  }
  const step = (n: number) => (view === 'month' ? show('month', addMonths(month, n)) : show('week', addDays(week, 7 * n)))
  const switchView = (v: View) => {
    if (v === view) return
    if (v === 'week') {
      // Today's week if it is in the shown month, else the month's first week.
      show('week', isCurrent ? new Date() : month)
    } else {
      // The month most of the week falls in (its Thursday).
      show('month', addDays(week, 3))
    }
  }

  // ← / → change month or week, T jumps to today, A / H switch to month / week.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 't' || e.key === 'T') show(view, new Date())
      else if (e.key === 'a' || e.key === 'A') switchView('month')
      else if (e.key === 'h' || e.key === 'H') switchView('week')
      else if ((e.key === 'n' || e.key === 'N') && !adding) {
        e.preventDefault() // don't type the "n" into the box that opens
        if (!document.querySelector(`[data-day="${today}"]`)) show(view, new Date())
        setAddToday(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="flex h-full flex-col">
      {/* top bar */}
      <header className="border-b border-zinc-200/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo />
            <span className="hidden text-[15px] font-semibold tracking-tight text-zinc-900 sm:inline">jobPlanner</span>
          </Link>

          <nav className="ml-auto flex items-center gap-0.5">
            <TopLink to="/onay" label="Onay bekleyenler" icon={<Inbox className="size-4" />}>
              Onay bekleyenler
              {!!drafts?.length && (
                <span className="rounded-md bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-700 tabular-nums">
                  {drafts.length}
                </span>
              )}
            </TopLink>
            <TopLink to="/projeler" label="Projeler" icon={<FolderKanban className="size-4" />}>
              Projeler
            </TopLink>
            <TopLink to="/notlar" label="Notlar" icon={<NotebookPen className="size-4" />}>
              Notlar
            </TopLink>
            <TopLink to="/istatistik" label="İstatistikler" icon={<ChartColumn className="size-4" />}>
              İstatistikler
            </TopLink>
          </nav>

          <Link
            to="/ara"
            className="hidden h-8 w-52 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 text-[13px] text-zinc-400 shadow-xs transition-colors hover:border-zinc-300 hover:text-zinc-600 md:flex"
          >
            <Search className="size-3.5" />
            <span className="flex-1">Ara…</span>
            <Kbd>⌘K</Kbd>
          </Link>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col px-4 pt-8 pb-5 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end gap-x-4 gap-y-3">
          <h1 className="mr-auto text-2xl font-semibold sm:text-3xl tracking-tight text-zinc-900 capitalize">
            {view === 'month' ? monthNameFmt.format(month) : weekTitle(week)}{' '}
            <span className="font-normal text-zinc-400">
              {(view === 'month' ? month : addDays(week, 6)).getFullYear()}
            </span>
          </h1>

          <button
            onClick={() => setLaterOpen(!laterOpen)}
            aria-pressed={laterOpen}
            className={cn(
              'hidden h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium shadow-xs transition-colors lg:inline-flex',
              laterOpen
                ? 'border-accent-200 bg-accent-50 text-accent-700'
                : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
            )}
            title="Tarihsiz görevler: sürükleyip bir güne bırakın"
          >
            <CalendarOff className="size-4" />
            Sonra
            {later.length > 0 && <span className="text-xs text-zinc-400 tabular-nums">{later.length}</span>}
          </button>

          <ViewSwitch view={view} onChange={switchView} />

          <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 shadow-xs">
            <button
              onClick={() => step(-1)}
              className="flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              aria-label={view === 'month' ? 'Önceki ay' : 'Önceki hafta'}
              title={`${view === 'month' ? 'Önceki ay' : 'Önceki hafta'} (←)`}
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              onClick={() => show(view, new Date())}
              disabled={isCurrent}
              className="h-8 rounded-md px-3 text-[13px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:text-zinc-400 disabled:hover:bg-transparent"
              title="Bugüne dön (T)"
            >
              Bugün
            </button>
            <button
              onClick={() => step(1)}
              className="flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              aria-label={view === 'month' ? 'Sonraki ay' : 'Sonraki hafta'}
              title={`${view === 'month' ? 'Sonraki ay' : 'Sonraki hafta'} (→)`}
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={pointerWithin}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={endDrag}
        >
        <div className="flex flex-1 gap-4">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {/* the week view stacks its days on narrow screens, so it needs no weekday row there */}
          <div className={cn('grid-cols-7 border-b border-zinc-200 bg-zinc-50', view === 'week' ? 'hidden md:grid' : 'grid')}>
            {WEEKDAY_SHORT.map((w, i) => (
              <div
                key={w}
                className={cn(
                  'px-1 py-2 text-center text-xs font-medium sm:px-3 sm:text-left',
                  i < 6 && 'border-r border-zinc-200',
                  i >= 5 ? 'text-zinc-400' : 'text-zinc-500',
                )}
              >
                {w}
              </div>
            ))}
          </div>

            {view === 'week' ? (
              <div className="grid flex-1 grid-cols-1 md:min-h-[26rem] md:grid-cols-7">
                {days.map((d, i) => {
                  const key = toKey(d)
                  return (
                    <WeekColumn
                      key={key}
                      date={d}
                      dayKey={key}
                      isToday={key === today}
                      hasNote={!!byDate.get(key)?.has_note}
                      due={dueByDate.get(key)}
                      tasks={tasksByDate.get(key) ?? []}
                      colorOf={colorOf}
                      projectName={projectName}
                      lastCol={i === 6}
                      draggingId={dragging?.task.id}
                      onAdd={openAdd}
                    />
                  )
                })}
              </div>
            ) : (
            <div className="grid flex-1 grid-cols-7 grid-rows-[repeat(6,minmax(4.25rem,1fr))] sm:grid-rows-[repeat(6,minmax(7rem,1fr))]">
              {days.map((d, i) => {
                const key = toKey(d)
                return (
                  <DayCell
                    key={key}
                    date={d}
                    dayKey={key}
                    inMonth={d.getMonth() === month.getMonth()}
                    isToday={key === today}
                    hasNote={!!byDate.get(key)?.has_note}
                    due={dueByDate.get(key)}
                    tasks={tasksByDate.get(key) ?? []}
                    colorOf={colorOf}
                    lastCol={i % 7 === 6}
                    lastRow={i >= 35}
                    draggingId={dragging?.task.id}
                    onAdd={openAdd}
                  />
                )
              })}
            </div>
            )}
            <DragOverlay dropAnimation={null}>
              {dragging && (
                <div style={{ width: dragging.width }} className="flex rotate-1 rounded-[5px] bg-white shadow-pop">
                  {view === 'week' ? (
                    <WeekTask task={dragging.task} color={colorOf(dragging.task)} project={projectName(dragging.task)} />
                  ) : (
                    <TaskLabel task={dragging.task} color={colorOf(dragging.task)} faded={false} />
                  )}
                </div>
              )}
            </DragOverlay>
        </div>
        {laterOpen && <LaterPanel tasks={later} colorOf={colorOf} draggingId={dragging?.task.id} />}
        </div>
        </DndContext>

        <div className="mt-4 flex items-center justify-center gap-4 md:justify-start">
          <ThemeToggle className="w-40 shrink-0" />
          <p className="hidden flex-1 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-400 md:flex">
            <span>Bir güne tıklayarak o günün planını açın</span>
            <span>Görevleri sürükleyip başka güne taşıyın</span>
            <span>
              <Kbd>N</Kbd> bugüne görev ekler
            </span>
            <span>
              <Kbd>←</Kbd> <Kbd>→</Kbd> {view === 'month' ? 'ay' : 'hafta'} değiştirir
            </span>
            <span>
              <Kbd>A</Kbd> <Kbd>H</Kbd> ay / hafta
            </span>
            <span>
              <Kbd>T</Kbd> bugün
            </span>
          </p>
          {/* balances the toggle so the hints stay centered */}
          <span className="hidden w-40 shrink-0 md:block" aria-hidden />
        </div>
      </div>
      </div>
      {adding && <AddPopover dayKey={adding.key} rect={adding.rect} onClose={() => setAdding(null)} />}
    </div>
  )
}

/** Quick add for one day, floating next to its calendar cell. */
function AddPopover({ dayKey, rect, onClose }: { dayKey: string; rect: DOMRect; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const date = parseKey(dayKey)!
  // Placed so the day's tasks stay visible as they are added: under the day, else above it,
  // else (a tall week column) beside it.
  const width = Math.min(352, window.innerWidth - 16)
  const height = 176
  const clampLeft = (x: number) => Math.max(8, Math.min(x, window.innerWidth - width - 8))
  let top: number
  let left = clampLeft(rect.left)
  if (rect.bottom + 6 + height <= window.innerHeight) top = rect.bottom + 6
  else if (rect.top - height - 6 >= 8) top = rect.top - height - 6
  else {
    top = Math.max(8, Math.min(rect.top + 40, window.innerHeight - height - 8))
    left = clampLeft(rect.right + 6 + width <= window.innerWidth ? rect.right + 6 : rect.left - width - 6)
  }

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    // The cell moves away under a fixed box when the page scrolls or resizes.
    const onMove = (e: Event) => {
      if (!(e.target instanceof Node) || !ref.current?.contains(e.target)) onClose()
    }
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`${formatLongDate(date)} için görev ekle`}
      style={{ top, left, width }}
      className="toast-in fixed z-40 rounded-xl border border-zinc-200 bg-white p-2 shadow-pop"
    >
      <div className="mb-1.5 flex items-center justify-between pr-0.5 pl-1.5">
        <span className="text-xs font-medium text-zinc-500">
          <span className="text-zinc-900">{formatLongDate(date)}</span> · <span className="capitalize">{formatWeekday(date)}</span>
        </span>
        <button
          onClick={onClose}
          className="flex size-6 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          aria-label="Kapat"
          title="Kapat (Esc)"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <QuickAdd date={dayKey} autoFocus onEscape={onClose} />
      <Link
        to={`/gun/${dayKey}`}
        className="mt-1.5 block px-1.5 text-xs text-zinc-500 hover:text-zinc-900 hover:underline"
      >
        Günün planını aç →
      </Link>
    </div>
  )
}

/** "+" shown on a day while hovering it; sits beside the day's link, not inside it. */
function AddButton({ dayKey, onAdd }: { dayKey: string; onAdd: (key: string) => void }) {
  return (
    <button
      onClick={() => onAdd(dayKey)}
      className="absolute top-1.5 right-1.5 z-[1] flex size-7 items-center justify-center rounded-md text-zinc-400 opacity-0 transition hover:bg-zinc-900/5 hover:text-zinc-900 focus-visible:opacity-100 group-hover/day:opacity-100"
      aria-label={`${dayKey} için görev ekle`}
      title="Görev ekle"
    >
      <Plus className="size-4" />
    </button>
  )
}

function TopLink({ to, icon, label, children }: { to: string; icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-label={label}
      title={label}
      className="inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 [&>svg]:text-zinc-400"
    >
      {icon}
      <span className="hidden items-center gap-1.5 lg:inline-flex">{children}</span>
    </Link>
  )
}

function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const options: [View, string, string][] = [
    ['month', 'Ay', 'A'],
    ['week', 'Hafta', 'H'],
  ]
  return (
    <div role="radiogroup" aria-label="Görünüm" className="flex rounded-lg bg-zinc-100 p-0.5">
      {options.map(([v, label, key]) => (
        <button
          key={v}
          role="radio"
          aria-checked={view === v}
          onClick={() => onChange(v)}
          title={`${label} görünümü (${key})`}
          className={cn(
            'h-8 rounded-md px-3 text-[13px] font-medium transition-colors',
            view === v ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-800',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** Label color for tasks without a project. */
const NO_PROJECT_COLOR = '#a1a1aa'
const MAX_LABELS = 3

function DayCell({
  date,
  dayKey,
  inMonth,
  isToday,
  hasNote,
  due,
  tasks,
  colorOf,
  lastCol,
  lastRow,
  draggingId,
  onAdd,
}: {
  date: Date
  dayKey: string
  inMonth: boolean
  isToday: boolean
  hasNote: boolean
  due?: Project[]
  tasks: Task[]
  colorOf: (t: Task) => string
  lastCol: boolean
  lastRow: boolean
  draggingId?: number
  onAdd: (key: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dayKey })
  const ordered = openFirst(tasks)
  const shown = ordered.slice(0, MAX_LABELS)
  const more = ordered.length - shown.length

  return (
    <div data-day={dayKey} className="group/day relative flex min-w-0">
    <AddButton dayKey={dayKey} onAdd={onAdd} />
    <Link
      ref={setNodeRef}
      to={`/gun/${dayKey}`}
      draggable={false} // the browser's own link dragging would cancel label drags
      aria-label={dayKey}
      aria-current={isToday ? 'date' : undefined}
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-1 border-zinc-200 p-1 outline-none transition-colors sm:p-1.5',
        !lastCol && 'border-r',
        !lastRow && 'border-b',
        isToday
          ? 'bg-accent-50'
          : !inMonth
            ? 'bg-zinc-50/80 hover:bg-zinc-100/70'
            : isWeekend(date)
              ? 'bg-zinc-50/50 hover:bg-zinc-50'
              : 'hover:bg-zinc-50',
        'focus-visible:relative focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset',
        isOver && draggingId != null && 'relative z-10 ring-2 ring-accent-500 ring-inset',
      )}
    >
      <div className="flex items-center justify-between px-0.5">
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-full text-sm tabular-nums',
            isToday
              ? 'bg-accent-600 font-semibold text-on-color'
              : inMonth
                ? 'font-medium text-zinc-800'
                : 'text-zinc-400',
          )}
        >
          {date.getDate()}
        </span>
        <DueFlags due={due} className="mr-auto ml-0.5 sm:ml-1" />
        {hasNote && (
          <NotebookPen
            className="mr-1 size-3.5 text-zinc-400 transition-opacity group-hover/day:opacity-0"
            aria-label="Not var"
          />
        )}
      </div>

      {shown.map((t) => (
        <DraggableLabel key={t.id} task={t} color={colorOf(t)} faded={!inMonth} hidden={t.id === draggingId} />
      ))}
      {more > 0 && (
        <span className="hidden px-1.5 text-[11px] font-medium text-zinc-500 sm:inline">+{more} görev daha</span>
      )}
      {/* narrow screens: a dot per task in place of the labels */}
      {ordered.length > 0 && (
        <span className={cn('flex flex-wrap gap-1 px-1 sm:hidden', !inMonth && 'opacity-60')}>
          {ordered.slice(0, 8).map((t) => (
            <span
              key={t.id}
              className={cn('size-1.5 rounded-full', t.status === 'done' && 'opacity-40')}
              style={{ backgroundColor: colorOf(t) }}
            />
          ))}
        </span>
      )}
    </Link>
    </div>
  )
}

/** Undated open tasks beside the calendar; drag one onto a day to plan it. */
function LaterPanel({
  tasks,
  colorOf,
  draggingId,
}: {
  tasks: Task[]
  colorOf: (t: Task) => string
  draggingId?: number
}) {
  return (
    <aside className="hidden w-52 shrink-0 flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white lg:flex xl:w-60">
      <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2">
        <span className="text-xs font-medium text-zinc-500">Sonra</span>
        <span className="text-xs text-zinc-400 tabular-nums">{tasks.length}</span>
        <Link to="/sonra" className="ml-auto text-xs text-zinc-400 hover:text-zinc-700 hover:underline">
          Tümü
        </Link>
      </div>
      {tasks.length === 0 ? (
        <p className="px-3 py-6 text-center text-xs leading-relaxed text-zinc-400">
          Tarihsiz görev yok. Görev eklerken tarih vermezseniz burada toplanır.
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2">
          <p className="px-1 pb-1 text-[11px] leading-snug text-zinc-400">Bir güne sürükleyip bırakın.</p>
          {tasks.map((t) => (
            <DraggableLater key={t.id} task={t} color={colorOf(t)} hidden={t.id === draggingId} />
          ))}
        </div>
      )}
    </aside>
  )
}

function DraggableLater({ task, color, hidden }: { task: Task; color: string; hidden: boolean }) {
  const { setNodeRef, listeners } = useDraggable({ id: `later-${task.id}`, data: { task } })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={cn('flex cursor-grab touch-none flex-col active:cursor-grabbing', hidden && 'opacity-30')}
    >
      <TaskLabel task={task} color={color} faded={false} />
    </div>
  )
}

/** Flags for the projects due on a day, in their colors. */
function DueFlags({ due, className }: { due?: Project[]; className?: string }) {
  if (!due?.length) return null
  const names = due.map((p) => p.name).join(', ')
  return (
    <span className={cn('flex items-center', className)} title={`Teslim: ${names}`} aria-label={`Teslim: ${names}`}>
      {due.map((p) => (
        <Flag key={p.id} className="-mr-0.5 size-3.5" style={{ color: p.color }} fill={p.color} />
      ))}
    </span>
  )
}

/** A label that can be dragged to another day. */
function DraggableLabel({ task, color, faded, hidden }: { task: Task; color: string; faded: boolean; hidden: boolean }) {
  const { setNodeRef, listeners } = useDraggable({ id: `task-${task.id}`, data: { task } })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={cn(
        'hidden min-w-0 cursor-grab touch-none flex-col active:cursor-grabbing sm:flex',
        hidden && 'opacity-30',
      )}
    >
      <TaskLabel task={task} color={color} faded={faded} />
    </div>
  )
}

/** A task as a small colored strip in the project's color; drafts are outlined, done ones faded. */
function TaskLabel({ task, color, faded }: { task: Task; color: string; faded: boolean }) {
  const done = task.status === 'done'
  const draft = task.status === 'draft'
  return (
    <span
      title={`${task.title} · ${STATUS_LABEL[task.status]}`}
      className={cn(
        'truncate rounded-[5px] border-l-[3px] py-0.5 pr-1.5 pl-1.5 text-[11.5px] leading-4 font-medium',
        done ? 'text-zinc-400 line-through decoration-zinc-400/60' : 'text-zinc-800',
        (done || faded) && 'opacity-60',
      )}
      style={{
        borderLeftColor: color,
        backgroundColor: draft ? 'transparent' : `color-mix(in srgb, ${color} ${done ? 8 : 16}%, transparent)`,
        boxShadow: draft ? `inset 0 0 0 1px color-mix(in srgb, ${color} 45%, transparent)` : undefined,
      }}
    >
      {task.plan_time && <span className="mr-1 font-normal text-zinc-500 tabular-nums">{task.plan_time}</span>}
      {task.title}
    </span>
  )
}

/** Open tasks first (in the day's order), then finished ones. */
function openFirst(tasks: Task[]): Task[] {
  return [...tasks.filter((t) => t.status !== 'done'), ...tasks.filter((t) => t.status === 'done')]
}

/** A day in the week view: every task of the day, a drop target, and a link to the day. */
function WeekColumn({
  date,
  dayKey,
  isToday,
  hasNote,
  due,
  tasks,
  colorOf,
  projectName,
  lastCol,
  draggingId,
  onAdd,
}: {
  date: Date
  dayKey: string
  isToday: boolean
  hasNote: boolean
  due?: Project[]
  tasks: Task[]
  colorOf: (t: Task) => string
  projectName: (t: Task) => string | undefined
  lastCol: boolean
  draggingId?: number
  onAdd: (key: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dayKey })
  const done = tasks.filter((t) => t.status === 'done').length
  const planned = totalEstimate(tasks.filter((t) => !isClosed(t.status)))

  return (
    <div data-day={dayKey} className="group/day relative flex min-w-0">
    <AddButton dayKey={dayKey} onAdd={onAdd} />
    <Link
      ref={setNodeRef}
      to={`/gun/${dayKey}`}
      draggable={false}
      aria-label={dayKey}
      aria-current={isToday ? 'date' : undefined}
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-1.5 border-zinc-200 p-2 outline-none transition-colors',
        !lastCol && 'border-b md:border-r md:border-b-0',
        isToday ? 'bg-accent-50' : isWeekend(date) ? 'bg-zinc-50/50 hover:bg-zinc-50' : 'hover:bg-zinc-50',
        'focus-visible:relative focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset',
        isOver && draggingId != null && 'relative z-10 ring-2 ring-accent-500 ring-inset',
      )}
    >
      <div className="mb-1 flex items-center gap-1.5 px-0.5">
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-full text-sm tabular-nums',
            isToday ? 'bg-accent-600 font-semibold text-on-color' : 'font-medium text-zinc-800',
          )}
        >
          {date.getDate()}
        </span>
        <span className="text-xs font-medium text-zinc-500 capitalize md:hidden">{formatWeekday(date)}</span>
        <DueFlags due={due} />
        {hasNote && <NotebookPen className="size-3.5 text-zinc-400" aria-label="Not var" />}
        {planned > 0 && (
          <span
            className="ml-auto text-[11px] whitespace-nowrap text-zinc-400 tabular-nums"
            title={`Açık görevlerin tahmini süresi: ${formatDuration(planned)}`}
          >
            {formatHours(planned)}
          </span>
        )}
        {tasks.length > 0 && (
          <span
            className={cn(
              'mr-7 text-[11px] whitespace-nowrap tabular-nums',
              planned > 0 ? 'ml-1' : 'ml-auto',
              done === tasks.length ? 'font-medium text-emerald-600' : 'text-zinc-400',
            )}
            title={`${done} / ${tasks.length} tamamlandı`}
          >
            {done}/{tasks.length}
          </span>
        )}
      </div>

      {openFirst(tasks).map((t) => (
        <DraggableWeekTask
          key={t.id}
          task={t}
          color={colorOf(t)}
          project={projectName(t)}
          hidden={t.id === draggingId}
        />
      ))}
    </Link>
    </div>
  )
}

function DraggableWeekTask({
  task,
  color,
  project,
  hidden,
}: {
  task: Task
  color: string
  project?: string
  hidden: boolean
}) {
  const { setNodeRef, listeners } = useDraggable({ id: `task-${task.id}`, data: { task } })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      className={cn('flex min-w-0 cursor-grab touch-none flex-col active:cursor-grabbing', hidden && 'opacity-30')}
    >
      <WeekTask task={task} color={color} project={project} />
    </div>
  )
}

/** A task in the week view: full title (up to 3 lines), status and project. */
function WeekTask({ task, color, project }: { task: Task; color: string; project?: string }) {
  const done = task.status === 'done'
  const draft = task.status === 'draft'
  return (
    <div
      title={`${task.title} · ${STATUS_LABEL[task.status]}`}
      className={cn('min-w-0 rounded-md border-l-[3px] px-2 py-1.5', done && 'opacity-60')}
      style={{
        borderLeftColor: color,
        backgroundColor: draft ? 'transparent' : `color-mix(in srgb, ${color} ${done ? 8 : 14}%, transparent)`,
        boxShadow: draft ? `inset 0 0 0 1px color-mix(in srgb, ${color} 45%, transparent)` : undefined,
      }}
    >
      <div
        className={cn(
          'line-clamp-3 text-[12.5px] leading-4 font-medium break-words',
          done ? 'text-zinc-400 line-through decoration-zinc-400/60' : 'text-zinc-800',
        )}
      >
        {task.plan_time && <span className="mr-1 font-semibold text-zinc-500 tabular-nums">{task.plan_time}</span>}
        {task.title}
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-1 overflow-hidden text-[11px] leading-3.5 text-zinc-500">
        <span className={cn('size-1.5 shrink-0 rounded-full', STATUS_DOT[task.status])} />
        {task.priority >= 2 && !done && (
          <Flag
            className={cn('size-3 shrink-0 fill-current', PRIORITY_COLOR[task.priority])}
            aria-label={`${PRIORITY_LABEL[task.priority]} öncelik`}
          />
        )}
        {task.repeat && <Repeat2 className="size-3 shrink-0" aria-label="Tekrarlayan görev" />}
        {task.estimate_minutes != null && (
          <span className="shrink-0 whitespace-nowrap tabular-nums" title={`Tahmini süre: ${formatDuration(task.estimate_minutes)}`}>
            {formatHours(task.estimate_minutes)}
          </span>
        )}
        {task.subtasks_total > 0 && (
          <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums" title="Alt adımlar">
            <ListChecks className="size-3" />
            {task.subtasks_done}/{task.subtasks_total}
          </span>
        )}
        <span className="min-w-0 truncate">{STATUS_LABEL[task.status]}</span>
        {project && <span className="truncate text-zinc-400">· {project}</span>}
      </div>
    </div>
  )
}
