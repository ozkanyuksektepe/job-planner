import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { CalendarClock, Check, List, SquareKanban } from 'lucide-react'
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
} from '@dnd-kit/core'
import type { Task, TaskStatus } from '../lib/api'
import { useUpdateWithUndo } from '../lib/hooks'
import { NEXT_STEP, PRIORITY_BAR, STATUS_DOT, STATUS_LABEL, isClosed } from '../lib/tasks'
import Modal from './Modal'
import { SelectBox, SelectToggle, useSelection } from './Selection'
import { TaskEditor, TaskMeta } from './TaskItem'
import { useTaskActions, useTaskRow } from './useTaskRow'
import { Button, ViewSwitch, cn, type ViewOption } from './ui'

export type TaskView = 'list' | 'board' | 'time'
const VIEWS: ViewOption<TaskView>[] = [
  { value: 'list', label: 'Liste', title: 'Liste görünümü', icon: List },
  { value: 'board', label: 'Pano', title: 'Pano (kanban) görünümü', icon: SquareKanban },
]
/** The hours of a day; only the day page has it. */
const TIME_VIEW: ViewOption<TaskView> = { value: 'time', label: 'Saat', title: 'Saat çizelgesi', icon: CalendarClock }

/** How a page shows its tasks; remembered under the given key. */
export function useTaskView(storageKey: string) {
  const [view, setView] = useState<TaskView>(() => {
    const saved = localStorage.getItem(storageKey)
    return saved === 'board' || saved === 'time' ? saved : 'list'
  })
  return [
    view,
    (v: TaskView) => {
      setView(v)
      localStorage.setItem(storageKey, v)
    },
  ] as const
}

export function TaskViewSwitch({
  view,
  onChange,
  day,
}: {
  view: TaskView
  onChange: (v: TaskView) => void
  day?: boolean
}) {
  return <ViewSwitch value={view} options={day ? [...VIEWS, TIME_VIEW] : VIEWS} onChange={onChange} />
}

/** The board's columns, in flow order. Cancelled tasks are not on the board. */
const COLUMNS: TaskStatus[] = ['draft', 'approved', 'in_progress', 'done']
/** Finished tasks pile up: only the latest are shown until asked for the rest. */
const DONE_SHOWN = 10

export function boardColumns(tasks: Task[]) {
  return COLUMNS.map((status) => {
    const list = tasks.filter((t) => t.status === status)
    // Latest finished first; one finished a moment ago has no completed_at until the refetch.
    if (status === 'done') list.sort((a, b) => (b.completed_at ?? '~').localeCompare(a.completed_at ?? '~'))
    return { status, tasks: list }
  })
}

/** Tasks as cards in a column per status; dragging a card to another column changes its status. */
export default function TaskBoard({
  tasks,
  context,
  openId,
  onOpen: setOpenId,
}: {
  tasks: Task[]
  /** On a day the cards name their project, in a project their day. */
  context: 'day' | 'project'
  /** The task open in the editor dialog. */
  openId: number | null
  onOpen: (id: number | null) => void
}) {
  const updateWithUndo = useUpdateWithUndo()
  const selecting = !!useSelection()?.active
  // Touch needs a short press first, so a swipe still scrolls the page and the columns.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  )
  const [dragging, setDragging] = useState<{ task: Task; width: number } | null>(null)
  // A day's list is short enough to show whole.
  const [allDone, setAllDone] = useState(context === 'day')

  const columns = boardColumns(tasks)

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    const task = e.active.data.current?.task as Task | undefined
    const to = e.over?.id as TaskStatus | undefined
    if (!task || !to || to === task.status) return
    updateWithUndo([task], { status: to }, to === 'done' ? 'Görev tamamlandı' : `Taşındı: ${STATUS_LABEL[to]}`)
  }

  return (
    <section aria-label="Pano">
      <div className="mb-2.5 flex min-h-6 items-center gap-2 px-1">
        <p className="text-xs text-zinc-400">Durumunu değiştirmek için kartı başka sütuna sürükleyin.</p>
        <div className="ml-auto">
          <SelectToggle />
        </div>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={(e) =>
          setDragging({
            task: e.active.data.current?.task as Task,
            width: e.active.rect.current.initial?.width ?? 240,
          })
        }
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="-mx-1 grid auto-cols-[minmax(14rem,1fr)] grid-flow-col gap-3 overflow-x-auto px-1 pb-2">
          {columns.map(({ status, tasks: list }) => {
            // While selecting, "Tümü" must not pick cards that are not on screen.
            const shown = status === 'done' && !allDone && !selecting ? list.slice(0, DONE_SHOWN) : list
            return (
              <Column key={status} status={status} count={list.length} target={!!dragging && dragging.task.status !== status}>
                {shown.map((t) => (
                  <BoardCard
                    key={t.id}
                    task={t}
                    context={context}
                    onOpen={() => setOpenId(t.id)}
                    lifted={t.id === dragging?.task.id}
                  />
                ))}
                {shown.length < list.length && (
                  <li>
                    <Button size="sm" variant="ghost" className="w-full" onClick={() => setAllDone(true)}>
                      {list.length - shown.length} görev daha göster
                    </Button>
                  </li>
                )}
              </Column>
            )
          })}
        </div>
        <DragOverlay dropAnimation={null}>
          {dragging && (
            <div style={{ width: dragging.width }} className="rotate-1 cursor-grabbing rounded-lg shadow-pop">
              <CardFace task={dragging.task} context={context} />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      <TaskDialog tasks={tasks} openId={openId} onOpen={setOpenId} />
    </section>
  )
}

/** The editor of the card or block that was clicked. */
export function TaskDialog({
  tasks,
  openId,
  onOpen: setOpenId,
}: {
  tasks: Task[]
  openId: number | null
  onOpen: (id: number | null) => void
}) {
  // Cancelled tasks are on the page as rows, which open in place.
  const open = openId != null ? tasks.find((t) => t.id === openId && t.status !== 'cancelled') : undefined
  // The open task left the page (deleted, cancelled, other project): an undo must not reopen it.
  const gone = openId != null && !open
  useEffect(() => {
    if (gone) setOpenId(null)
  }, [gone, setOpenId])
  return (
    <Modal open={!!open} onClose={() => setOpenId(null)} title="Görevi düzenle" wide>
      {open && <CardEditor key={open.id} task={open} onClose={() => setOpenId(null)} />}
    </Modal>
  )
}

function Column({
  status,
  count,
  target,
  children,
}: {
  status: TaskStatus
  count: number
  /** A card from another column is being dragged. */
  target: boolean
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      aria-label={STATUS_LABEL[status]}
      className={cn(
        'flex min-h-48 min-w-0 flex-col rounded-xl p-2 ring-inset transition-colors',
        isOver && target ? 'bg-accent-50 ring-2 ring-accent-500' : 'bg-zinc-50 ring-1 ring-zinc-200/60',
      )}
    >
      <h2 className="flex items-center gap-2 px-1.5 pt-1 pb-2.5 text-[13px] font-medium text-zinc-700">
        <span className={cn('size-2 rounded-full', STATUS_DOT[status])} />
        {STATUS_LABEL[status]}
        <span className="text-xs font-normal text-zinc-400 tabular-nums">{count}</span>
      </h2>
      {count === 0 ? (
        <p className="px-1.5 py-6 text-center text-xs text-zinc-400">Görev yok</p>
      ) : (
        <ul className="flex flex-col gap-2">{children}</ul>
      )}
    </section>
  )
}

export function BoardCard({
  task,
  context,
  onOpen,
  lifted,
}: {
  task: Task
  context: 'day' | 'project'
  onOpen: () => void
  lifted: boolean
}) {
  const { setStatus, cursor, active, rowRef } = useTaskRow(task, onOpen)
  const sel = useSelection()
  const selecting = !!sel?.active
  const selected = !!sel?.has(task.id)
  const next = NEXT_STEP[task.status]
  const { setNodeRef, listeners } = useDraggable({ id: task.id, data: { task }, disabled: selecting })

  return (
    <li
      ref={(el) => {
        rowRef.current = el
        setNodeRef(el)
      }}
      {...listeners}
      data-task-row={task.id}
      className={cn(
        'group/card relative rounded-lg select-none [-webkit-touch-callout:none]',
        !selecting && 'cursor-grab active:cursor-grabbing',
        lifted && 'opacity-30',
      )}
    >
      <CardFace
        task={task}
        context={context}
        active={active}
        selected={selected}
        box={selecting && <SelectBox checked={selected} onToggle={(range) => sel!.toggle(task.id, range)} />}
        onClick={(e) => {
          cursor?.setActive(task.id)
          // As in the lists: ⌘/Ctrl-click picks the card, Shift a range.
          if (sel && (selecting || e.metaKey || e.ctrlKey)) sel.toggle(task.id, e.shiftKey)
          else onOpen()
        }}
      />
      {next && !selecting && (
        <Button
          size="sm"
          onClick={() => setStatus(next.to)}
          className="absolute right-2 bottom-2 opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100"
        >
          {next.label}
        </Button>
      )}
    </li>
  )
}

/** The card as drawn, on the board and under the pointer while dragged. */
export function CardFace({
  task,
  context,
  active,
  selected,
  box,
  onClick,
}: {
  task: Task
  context: 'day' | 'project'
  active?: boolean
  selected?: boolean
  box?: ReactNode
  onClick?: (e: MouseEvent) => void
}) {
  const closed = isClosed(task.status)
  return (
    <div
      className={cn(
        'relative flex items-start gap-2 rounded-lg border border-zinc-200/80 shadow-card transition-colors',
        selected ? 'bg-accent-50' : 'bg-white hover:border-zinc-300',
        active && 'ring-2 ring-accent-500/70',
        !!box && 'pl-3',
      )}
    >
      {!closed && PRIORITY_BAR[task.priority] && (
        <span
          aria-hidden
          className={cn('absolute inset-y-2.5 left-0 w-[3px] rounded-r-full', PRIORITY_BAR[task.priority])}
        />
      )}
      {box && <span className="pt-2.5">{box}</span>}
      <button type="button" onClick={onClick} className={cn('min-w-0 flex-1 cursor-[inherit] py-2.5 pr-3 text-left', !box && 'pl-3')}>
        <span
          className={cn('flex items-start gap-1.5 text-sm leading-5', closed ? 'text-zinc-500' : 'text-zinc-900')}
        >
          {task.status === 'done' && <Check className="mt-[3px] size-3.5 shrink-0 text-emerald-500" strokeWidth={3} />}
          <span className="min-w-0 break-words">{task.title}</span>
        </span>
        {/* the links in it would get in the way of dragging */}
        <span className="pointer-events-none block">
          <TaskMeta task={task} showDate={context === 'project'} showProject={context === 'day'} />
        </span>
      </button>
    </div>
  )
}

function CardEditor({ task, onClose }: { task: Task; onClose: () => void }) {
  const { save, saveUndo } = useTaskActions(task)
  return (
    <TaskEditor
      task={task}
      save={save}
      // The undo toast sits under the dialog, so the dialog makes way for it.
      saveUndo={(patch, message) => {
        saveUndo(patch, message)
        onClose()
      }}
      onClose={onClose}
      className=""
    />
  )
}
