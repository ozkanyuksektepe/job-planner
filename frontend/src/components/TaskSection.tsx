import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Task } from '../lib/api'
import TaskItem, { type TaskContext } from './TaskItem'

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
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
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
      {isOpen && (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              context={context}
              expanded={expanded === t.id}
              onToggle={() => onToggle(t.id)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
