import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Task } from '../lib/api'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import TaskItem, { type TaskContext } from './TaskItem'
import { SelectToggle } from './Selection'
import SortableTaskItem from './SortableTaskItem'
import { cn } from './ui'

type Props = {
  title?: ReactNode
  tasks: Task[]
  context: TaskContext
  expanded: number | null
  onToggle: (id: number) => void
  /** Collapsible sections start open unless defaultOpen is false. */
  collapsible?: boolean
  defaultOpen?: boolean
  action?: ReactNode
  highlight?: string[]
  /** Shows the "Seç" button (selection mode) in the heading. */
  selectToggle?: boolean
  /** Enables drag-and-drop ordering; receives the ids in their new order. */
  onReorder?: (ids: number[]) => void
}

const listClass = 'divide-y divide-zinc-100 rounded-xl border border-zinc-200/80 bg-white shadow-card'

/** A titled list of tasks inside one card; renders nothing when empty. */
export default function TaskSection({
  title,
  tasks,
  context,
  expanded,
  onToggle,
  collapsible,
  defaultOpen = true,
  action,
  onReorder,
  highlight,
  selectToggle,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  if (tasks.length === 0) return null
  const isOpen = !collapsible || open

  const heading = 'flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase'
  const count = <span className="font-medium text-zinc-300 tabular-nums">{tasks.length}</span>

  return (
    <section>
      {title && (
        <div className="mb-2.5 flex min-h-7 items-center gap-2 px-1">
          {collapsible ? (
            <button
              onClick={() => setOpen((v) => !v)}
              className={cn(heading, 'hover:text-zinc-600')}
              aria-expanded={open}
            >
              <ChevronRight className={cn('-ml-1 size-3.5 transition-transform', open && 'rotate-90')} />
              {title} {count}
            </button>
          ) : (
            <h2 className={heading}>
              {title} {count}
            </h2>
          )}
          {(action || selectToggle) && (
            <div className="ml-auto flex items-center gap-2">
              {selectToggle && <SelectToggle />}
              {action}
            </div>
          )}
        </div>
      )}
      {isOpen &&
        (onReorder ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis]}
            onDragEnd={(e: DragEndEvent) => {
              const { active, over } = e
              if (!over || active.id === over.id) return
              const ids = tasks.map((t) => t.id)
              onReorder(arrayMove(ids, ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id))))
            }}
          >
            <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              <ul className={listClass}>
                {tasks.map((t) => (
                  <SortableTaskItem
                    key={t.id}
                    task={t}
                    context={context}
                    expanded={expanded === t.id}
                    onToggle={() => onToggle(t.id)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        ) : (
          <ul className={listClass}>
            {tasks.map((t) => (
              <TaskItem
                key={t.id}
                task={t}
                context={context}
                highlight={highlight}
                expanded={expanded === t.id}
                onToggle={() => onToggle(t.id)}
              />
            ))}
          </ul>
        ))}
    </section>
  )
}
