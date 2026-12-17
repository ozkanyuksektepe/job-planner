import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import type { Task } from '../lib/api'
import TaskItem, { type TaskContext } from './TaskItem'

type Props = {
  task: Task
  context: TaskContext
  expanded: boolean
  onToggle: () => void
}

/** TaskItem with a drag handle; must be inside a SortableContext. */
export default function SortableTaskItem(props: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: props.task.id,
  })

  return (
    <TaskItem
      {...props}
      sortable={{
        ref: setNodeRef,
        style: { transform: CSS.Translate.toString(transform), transition },
        dragging: isDragging,
        handle: (
          <button
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            className="absolute top-3 left-1.5 cursor-grab touch-none rounded p-0.5 text-zinc-300 opacity-0 group-hover/task:opacity-100 hover:text-zinc-500 focus-visible:opacity-100 active:cursor-grabbing"
            aria-label="Sürükleyerek sırala"
            title="Sürükleyerek sırala"
          >
            <GripVertical className="size-4" />
          </button>
        ),
      }}
    />
  )
}
