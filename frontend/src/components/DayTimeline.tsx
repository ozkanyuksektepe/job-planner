import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { Check, Flag } from 'lucide-react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import type { Task } from '../lib/api'
import { useProjects, useUpdateWithUndo } from '../lib/hooks'
import { NO_PROJECT_COLOR, PRIORITY_COLOR, PRIORITY_LABEL, isClosed } from '../lib/tasks'
import { formatDuration } from '../lib/time'
import {
  DAY,
  DEFAULT_LENGTH,
  hourRange,
  placeTasks,
  snapLength,
  snapStart,
  toTime,
  type Placed,
} from '../lib/timeline'
import QuickAdd from './QuickAdd'
import { SelectBox, SelectToggle, useSelection } from './Selection'
import { BoardCard, CardFace, TaskDialog } from './TaskBoard'
import { useTaskRow } from './useTaskRow'
import { Button, cn } from './ui'

// One minute is one pixel: an hour is 60 px, a drag step 15 px.

// The two places a task can be dropped on.
const TIMELINE = 'timeline'
const UNTIMED = 'untimed'

/** The day's tasks split for this view; `shown` is the order on the page. */
export function timelineTasks(tasks: Task[]) {
  const timed = placeTasks(tasks.filter((t) => t.status !== 'cancelled'))
  const untimed = tasks.filter((t) => !t.plan_time && !isClosed(t.status))
  const rest = tasks.filter((t) => t.status === 'cancelled' || (t.status === 'done' && !t.plan_time))
  return { timed, untimed, rest, shown: [...timed.map((p) => p.task), ...untimed, ...rest] }
}

const nowMinutes = () => {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

function useNowMinutes() {
  const [now, setNow] = useState(nowMinutes)
  useEffect(() => {
    const id = setInterval(() => setNow(nowMinutes()), 20_000)
    return () => clearInterval(id)
  }, [])
  return now
}

const pointerY = (e: Event) =>
  'touches' in e ? ((e as TouchEvent).touches[0]?.clientY ?? null) : (e as MouseEvent).clientY

/**
 * The day by the hour: tasks with a time as blocks, the others beside them. Dragging a task sets,
 * changes or removes its time, dragging a block's lower edge its duration; clicking a free time
 * adds a task there.
 */
export default function DayTimeline({
  date,
  tasks,
  isToday,
  openId,
  onOpen,
}: {
  date: string
  tasks: Task[]
  isToday: boolean
  /** The task open in the editor dialog. */
  openId: number | null
  onOpen: (id: number | null) => void
}) {
  const { timed, untimed } = timelineTasks(tasks)
  const now = useNowMinutes()
  const [wholeDay, setWholeDay] = useState(false)
  const [firstHour, lastHour] = wholeDay ? [0, 24] : hourRange(timed, isToday ? now : null)
  const from = firstHour * 60
  const to = lastHour * 60
  const updateWithUndo = useUpdateWithUndo()
  const [adding, setAdding] = useState<number | null>(null)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  )
  const grid = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState<{ task: Task; width: number } | null>(null)
  // Where the dragged task's top edge is on the screen, from the pointer: the page may scroll meanwhile.
  const drag = useRef({ y: 0, offset: 0 })
  const [target, setTarget] = useState<number | null>(null)
  const startAt = () =>
    snapStart(from + drag.current.y - drag.current.offset - (grid.current?.getBoundingClientRect().top ?? 0), from, to)

  useEffect(() => {
    if (!dragging) return
    const onMove = (e: Event) => {
      drag.current.y = pointerY(e) ?? drag.current.y
      update()
    }
    const update = () => setTarget(startAt())
    window.addEventListener('mousemove', onMove, true)
    window.addEventListener('touchmove', onMove, true)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('mousemove', onMove, true)
      window.removeEventListener('touchmove', onMove, true)
      window.removeEventListener('scroll', update, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging, from, to])

  const onDragStart = (e: DragStartEvent) => {
    // dnd-kit has not measured the task yet at this point.
    const rect = (e.activatorEvent.target as Element).closest('[data-task-row]')?.getBoundingClientRect()
    const y = pointerY(e.activatorEvent) ?? 0
    drag.current = { y, offset: rect ? y - rect.top : 0 }
    setAdding(null)
    setTarget(null)
    setDragging({ task: e.active.data.current?.task as Task, width: Math.min(rect?.width ?? 280, 320) })
  }
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    const task = e.active.data.current?.task as Task | undefined
    if (!task) return
    if (e.over?.id === TIMELINE) {
      const time = toTime(startAt())
      if (time !== task.plan_time) updateWithUndo([task], { plan_time: time }, `Saat: ${time}`)
    } else if (e.over?.id === UNTIMED && task.plan_time) {
      updateWithUndo([task], { plan_time: null }, 'Saati kaldırıldı')
    }
  }

  return (
    <section aria-label="Saat çizelgesi">
      <div className="mb-2.5 flex min-h-6 items-center gap-2 px-1">
        <p className="text-xs text-zinc-400">Saat vermek için görevi sürükleyin, eklemek için boş bir saate tıklayın.</p>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button size="sm" variant="ghost" aria-pressed={wholeDay} onClick={() => setWholeDay(!wholeDay)}>
            {wholeDay ? 'Saatleri daralt' : 'Tüm gün'}
          </Button>
          <SelectToggle />
        </div>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="@container">
          <div className="flex flex-col gap-6 @3xl:flex-row @3xl:items-start">
            <Grid
              gridRef={grid}
              from={from}
              to={to}
              onPick={(min) => setAdding(snapStart(min - 7, from, to))}
              preview={dragging && target != null ? { start: target, task: dragging.task } : null}
            >
              <ul>
                {timed.map((p) => (
                  <Block key={p.task.id} placed={p} from={from} onOpen={() => onOpen(p.task.id)} lifted={dragging?.task.id === p.task.id} />
                ))}
              </ul>
              {isToday && now >= from && now <= to && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 h-px bg-rose-600" style={{ top: now - from }}>
                  <span className="absolute -top-[3px] -left-1 size-[7px] rounded-full bg-rose-600" />
                </div>
              )}
              {adding != null && (
                <AddBox key={adding} date={date} start={adding} from={from} onClose={() => setAdding(null)} />
              )}
            </Grid>
            <Untimed target={dragging?.task.plan_time != null}>
              {untimed.map((t) => (
                <BoardCard
                  key={t.id}
                  task={t}
                  context="day"
                  onOpen={() => onOpen(t.id)}
                  lifted={t.id === dragging?.task.id}
                />
              ))}
            </Untimed>
          </div>
        </div>
        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div style={{ width: dragging.width }} className="cursor-grabbing rounded-lg opacity-80 shadow-pop">
              <CardFace task={dragging.task} context="day" />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      <TaskDialog tasks={tasks} openId={openId} onOpen={onOpen} />
    </section>
  )
}

/** The hour lines; a click on a free spot gives its minute of the day. */
function Grid({
  gridRef,
  from,
  to,
  onPick,
  preview,
  children,
}: {
  gridRef: RefObject<HTMLDivElement | null>
  from: number
  to: number
  onPick: (min: number) => void
  preview: { start: number; task: Task } | null
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: TIMELINE })
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from / 60 + i)
  return (
    <div className="min-w-0 flex-1 rounded-xl border border-zinc-200/80 bg-white py-3 pr-3 shadow-card @3xl:flex-[2]">
      <div
        className="relative ml-14"
        style={{ height: to - from }}
        ref={(el) => {
          gridRef.current = el
          setNodeRef(el)
        }}
      >
        <div
          className="absolute inset-0 cursor-copy"
          onClick={(e) => onPick(from + e.clientY - e.currentTarget.getBoundingClientRect().top)}
          title="Bu saate görev ekle"
        />
        {[...hours, to / 60].map((h) => (
          <div
            key={h}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 border-t border-zinc-100"
            style={{ top: h * 60 - from }}
          >
            <span className="absolute -top-2 -left-12 w-9 text-right text-[11px] leading-4 text-zinc-400 tabular-nums">
              {String(h % 24).padStart(2, '0')}:00
            </span>
          </div>
        ))}
        {children}
        {preview && isOver && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 z-20 rounded-md border-2 border-dashed border-accent-500 bg-accent-50 px-2 text-xs font-semibold text-accent-700 tabular-nums"
            style={{
              top: preview.start - from,
              height: Math.max(20, Math.min(preview.task.estimate_minutes ?? DEFAULT_LENGTH, DAY - preview.start)),
            }}
          >
            {toTime(preview.start)}
          </div>
        )}
      </div>
    </div>
  )
}

function Block({
  placed: { task, start, end, lane, lanes },
  from,
  onOpen,
  lifted,
}: {
  placed: Placed
  from: number
  onOpen: () => void
  lifted: boolean
}) {
  const { saveUndo, setStatus, cursor, active, rowRef } = useTaskRow(task, onOpen)
  const { data: projects } = useProjects()
  const project = projects?.find((p) => p.id === task.project_id)
  const sel = useSelection()
  const selecting = !!sel?.active
  const selected = !!sel?.has(task.id)
  const [length, setLength] = useState<number | null>(null) // while its lower edge is dragged
  const { setNodeRef, listeners } = useDraggable({
    id: task.id,
    data: { task },
    disabled: selecting || length != null,
  })

  const closed = isClosed(task.status)
  const color = project?.color ?? NO_PROJECT_COLOR
  const height = length ?? end - start
  const minutes = length ?? task.estimate_minutes
  const tall = height >= 44

  const resize = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const handle = e.currentTarget
    handle.setPointerCapture(e.pointerId)
    const top = () => rowRef.current?.getBoundingClientRect().top ?? 0
    let next: number | null = null
    const move = (ev: PointerEvent) => {
      next = snapLength(start, start + ev.clientY - top())
      setLength(next)
    }
    const stop = (ev: PointerEvent) => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', stop)
      handle.removeEventListener('pointercancel', stop)
      setLength(null)
      if (ev.type === 'pointerup' && next != null && next !== task.estimate_minutes)
        saveUndo({ estimate_minutes: next }, `Süre: ${formatDuration(next)}`)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', stop)
    handle.addEventListener('pointercancel', stop)
  }

  return (
    <li
      ref={(el) => {
        rowRef.current = el
        setNodeRef(el)
      }}
      {...listeners}
      data-task-row={task.id}
      style={{
        top: start - from,
        height: height - 2,
        left: `calc(${(lane / lanes) * 100}% + 2px)`,
        width: `calc(${100 / lanes}% - 4px)`,
        borderLeftColor: color,
        backgroundColor: selected ? undefined : `color-mix(in srgb, ${color} 14%, var(--color-white))`,
      }}
      className={cn(
        'group/block absolute flex gap-1.5 overflow-hidden rounded-md border-l-[3px] pr-2 pl-1.5 select-none [-webkit-touch-callout:none]',
        tall ? 'items-start pt-1.5' : 'items-center',
        !selecting && 'cursor-grab active:cursor-grabbing',
        selected && 'bg-accent-100',
        closed && 'opacity-60',
        lifted && 'opacity-30',
        length != null && 'z-20 shadow-pop',
        active && 'z-[1] ring-2 ring-accent-500/70',
      )}
    >
      {selecting ? (
        <SelectBox checked={selected} onToggle={(range) => sel!.toggle(task.id, range)} />
      ) : (
        <button
          onClick={() => setStatus(task.status === 'done' ? 'approved' : 'done')}
          className={cn(
            'flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors',
            tall && 'mt-0.5',
            task.status === 'done'
              ? 'border-emerald-500 bg-emerald-500 text-on-color'
              : 'border-zinc-400 text-transparent hover:border-emerald-500 hover:text-emerald-500',
          )}
          aria-label={task.status === 'done' ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle'}
          title={task.status === 'done' ? 'Geri al' : 'Tamamla'}
        >
          <Check className="size-2.5" strokeWidth={3.5} />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          cursor?.setActive(task.id)
          if (sel && (selecting || e.metaKey || e.ctrlKey)) sel.toggle(task.id, e.shiftKey)
          else onOpen()
        }}
        title={`${task.plan_time} · ${task.title}`}
        className={cn('min-w-0 flex-1 cursor-[inherit] flex self-stretch text-left', tall ? 'flex-col' : 'items-center gap-2')}
      >
        <span
          className={cn(
            'truncate text-[13px] leading-5 font-medium',
            closed ? 'text-zinc-500 line-through' : 'text-zinc-900',
            !tall && 'min-w-0',
          )}
        >
          {task.title}
        </span>
        <span className={cn('flex items-center gap-1.5 text-xs whitespace-nowrap text-zinc-500 tabular-nums', !tall && 'shrink-0')}>
          {task.plan_time}
          {minutes != null && `–${toTime(start + minutes)}`}
          {task.priority > 0 && !closed && (
            <Flag className={cn('size-3 shrink-0 fill-current', PRIORITY_COLOR[task.priority])} aria-label={PRIORITY_LABEL[task.priority]} />
          )}
          {tall && project && <span className="truncate">{project.name}</span>}
        </span>
      </button>
      {!selecting && (
        <div
          onPointerDown={resize}
          // not a drag of the block
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          title="Süreyi değiştirmek için sürükleyin"
          className="absolute inset-x-0 bottom-0 flex h-2 cursor-ns-resize touch-none items-end justify-center pb-0.5"
        >
          <span className="h-0.5 w-6 rounded-full bg-zinc-400 opacity-0 group-hover/block:opacity-100" />
        </div>
      )}
    </li>
  )
}

/** Open tasks without a time; a block dropped here loses its time. */
function Untimed({ target, children }: { target: boolean; children: ReactNode[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: UNTIMED })
  return (
    <section
      ref={setNodeRef}
      aria-label="Saatsiz görevler"
      className={cn(
        // first on a narrow page, where the hours are long to scroll past
        '-order-1 min-w-0 rounded-xl p-2 ring-inset transition-colors @3xl:sticky @3xl:top-6 @3xl:order-none @3xl:max-h-[calc(100dvh-3rem)] @3xl:flex-1 @3xl:overflow-y-auto',
        isOver && target ? 'bg-accent-50 ring-2 ring-accent-500' : 'bg-zinc-50 ring-1 ring-zinc-200/60',
      )}
    >
      <h2 className="flex items-center gap-2 px-1.5 pt-1 pb-2.5 text-[13px] font-medium text-zinc-700">
        Saatsiz
        <span className="text-xs font-normal text-zinc-400 tabular-nums">{children.length}</span>
      </h2>
      {children.length === 0 ? (
        <p className="px-1.5 pt-1 pb-4 text-center text-xs text-zinc-400">
          {target ? 'Saatini kaldırmak için buraya bırakın' : 'Saati olmayan açık görev yok'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">{children}</ul>
      )}
    </section>
  )
}

/** Quick add at a time picked on the timeline. */
function AddBox({ date, start, from, onClose }: { date: string; start: number; from: number; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) closeRef.current()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [])
  const time = toTime(start)
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Saat ${time} için görev ekle`}
      style={{ top: start - from }}
      className="absolute inset-x-0 z-30 rounded-xl border-t-2 border-accent-500 bg-white shadow-pop"
    >
      <p className="px-3.5 pt-2 pb-1.5 text-xs font-semibold text-accent-700 tabular-nums">{time}</p>
      <QuickAdd date={date} time={time} autoFocus onEscape={onClose} onAdded={onClose} />
    </div>
  )
}
