import { useState } from 'react'
import { Check, Plus, X } from 'lucide-react'
import type { Subtask } from '../lib/api'
import { useSubtaskActions, useSubtasks } from '../lib/hooks'
import { cn, labelClass } from './ui'

/** A task's checklist inside its editor: check, rename (click the text), remove, add with Enter. */
export default function SubtaskList({ taskId }: { taskId: number }) {
  const { data: subtasks } = useSubtasks(taskId)
  const actions = useSubtaskActions(taskId)
  const [draft, setDraft] = useState('')
  const list = subtasks ?? []
  const done = list.filter((s) => s.done).length

  const add = () => {
    const title = draft.trim()
    if (!title) return
    actions.add(title)
    setDraft('')
  }

  return (
    <div>
      <div className={cn(labelClass, 'flex items-center gap-2')}>
        Alt adımlar
        {list.length > 0 && (
          <span className={cn('tabular-nums', done === list.length ? 'text-emerald-600' : 'text-zinc-400')}>
            {done}/{list.length}
          </span>
        )}
      </div>
      <div className="rounded-lg border border-zinc-200 bg-white">
        {list.length > 0 && (
          <ul className="divide-y divide-zinc-100">
            {list.map((s) => (
              <SubtaskRow
                key={s.id}
                subtask={s}
                onToggle={() => actions.toggle(s)}
                onRename={(t) => actions.rename(s, t)}
                onRemove={() => actions.remove(s)}
              />
            ))}
          </ul>
        )}
        <div className={cn('flex items-center gap-2 px-2.5', list.length > 0 && 'border-t border-zinc-100')}>
          <Plus className="size-3.5 shrink-0 text-zinc-400" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              } else if (e.key === 'Escape' && draft) {
                e.preventDefault() // nor close the dialog around it
                e.stopPropagation() // clear the text before closing the editor
                setDraft('')
              }
            }}
            onBlur={add}
            placeholder="Alt adım ekle…"
            maxLength={500}
            aria-label="Yeni alt adım"
            className="h-9 min-w-0 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
          />
        </div>
      </div>
    </div>
  )
}

function SubtaskRow({
  subtask,
  onToggle,
  onRename,
  onRemove,
}: {
  subtask: Subtask
  onToggle: () => void
  onRename: (title: string) => void
  onRemove: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(subtask.title)
  const saved = subtask.id > 0 // not yet saved steps can't be changed

  const commit = () => {
    setEditing(false)
    const t = title.trim()
    if (!t) setTitle(subtask.title)
    else if (t !== subtask.title) onRename(t)
  }

  return (
    <li className="group/sub flex items-center gap-2.5 px-2.5 py-1.5">
      <button
        onClick={onToggle}
        disabled={!saved}
        role="checkbox"
        aria-checked={subtask.done}
        aria-label={subtask.title}
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded border-[1.5px] transition-colors',
          subtask.done
            ? 'border-emerald-500 bg-emerald-500 text-on-color'
            : 'border-zinc-300 text-transparent hover:border-emerald-500',
        )}
      >
        <Check className="size-2.5" strokeWidth={3.5} />
      </button>
      {editing ? (
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              setTitle(subtask.title)
              setEditing(false)
            }
          }}
          maxLength={500}
          aria-label="Alt adım"
          className="h-6 min-w-0 flex-1 rounded bg-zinc-50 px-1 text-sm text-zinc-900 outline-none ring-1 ring-zinc-200"
        />
      ) : (
        <button
          onClick={() => saved && setEditing(true)}
          className={cn(
            'min-w-0 flex-1 px-1 text-left text-sm break-words',
            subtask.done ? 'text-zinc-400 line-through decoration-zinc-300' : 'text-zinc-800',
          )}
          title="Düzenle"
        >
          {subtask.title}
        </button>
      )}
      <button
        onClick={onRemove}
        disabled={!saved}
        className="rounded p-0.5 text-zinc-300 opacity-0 transition hover:bg-zinc-100 hover:text-zinc-700 focus-visible:opacity-100 group-hover/sub:opacity-100"
        aria-label={`“${subtask.title}” adımını sil`}
        title="Sil"
      >
        <X className="size-3.5" />
      </button>
    </li>
  )
}
