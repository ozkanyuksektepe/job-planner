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
import SortableTaskItem from './SortableTaskItem'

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
  /** Enables drag-and-drop ordering; receives the ids in their new order. */
  onReorder?: (ids: number[]) => void
}

/** A titled list of tasks; renders nothing when empty. */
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
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  if (tasks.length === 0) return null
  const isOpen = !collapsible || open

  const heading = 'flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-400'

  return (
    <section>
      {title && (
        <div className="mb-2 flex items-center gap-2">
          {collapsible ? (
            <button onClick={() => setOpen((v) => !v)} className={`${heading} hover:text-slate-600`} aria-expanded={open}>
              <ChevronRight className={`size-4 transition-transform ${open ? 'rotate-90' : ''}`} />
              {title} ({tasks.length})
            </button>
          ) : (
            <h2 className={heading}>
              {title} <span className="font-normal">({tasks.length})</span>
            </h2>
          )}
          {action && <div className="ml-auto">{action}</div>}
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
              <ul className="space-y-2">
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
          <ul className="space-y-2">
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
