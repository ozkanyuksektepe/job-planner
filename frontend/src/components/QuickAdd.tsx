import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useCreateTask, useProjects } from '../lib/hooks'
import { parseKey } from '../lib/dates'
import { Button } from './ui'

export const QUICK_ADD_ID = 'quick-add'

type Props = {
  /** Fixed day for new tasks (day page). Omit to show a date picker instead. */
  date?: string
  /** Fixed project for new tasks (project page). Omit to show a project picker instead. */
  projectId?: number
}

const pickerClass =
  'h-7 shrink-0 cursor-pointer rounded-md border-0 bg-zinc-100 px-2 text-xs text-zinc-600 outline-none hover:bg-zinc-200/70 focus:ring-2 focus:ring-zinc-900/10'

export default function QuickAdd({ date, projectId }: Props) {
  const [title, setTitle] = useState('')
  const [pickedProject, setPickedProject] = useState<number | null>(null)
  const [pickedDate, setPickedDate] = useState('')
  const create = useCreateTask()
  const { data: projects } = useProjects()
  const activeProjects = projects?.filter((p) => !p.archived) ?? []

  const submit = () => {
    const t = title.trim()
    if (!t) return
    // Clear right away so the next task can be typed while this one saves;
    // put the text back if saving fails and nothing new was typed.
    setTitle('')
    create.mutate(
      {
        title: t,
        plan_date: date ?? (parseKey(pickedDate) ? pickedDate : null),
        project_id: projectId ?? pickedProject,
      },
      { onError: () => setTitle((cur) => cur || t) },
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200/80 bg-white py-2 pr-2 pl-3.5 shadow-card transition focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-900/5"
    >
      <Plus className="size-4 shrink-0 text-zinc-400" />
      <input
        id={QUICK_ADD_ID}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        placeholder="Yeni görev ekle…"
        maxLength={500}
        autoComplete="off"
        aria-label="Yeni görev"
        aria-invalid={create.isError || undefined}
        className="h-7 min-w-40 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
      />

      {projectId === undefined && activeProjects.length > 0 && (
        <select
          value={pickedProject ?? ''}
          onChange={(e) => setPickedProject(e.target.value ? Number(e.target.value) : null)}
          className={pickerClass}
          aria-label="Proje"
        >
          <option value="">Projesiz</option>
          {activeProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {date === undefined && (
        <input
          type="date"
          value={pickedDate}
          onChange={(e) => setPickedDate(e.target.value)}
          className={pickerClass}
          aria-label="Tarih (boş bırakılırsa tarihsiz)"
          title="Boş bırakılırsa tarihsiz"
        />
      )}

      {create.isError && <span className="shrink-0 text-xs text-rose-600">Kaydedilemedi</span>}
      <Button type="submit" variant="primary" size="sm" disabled={!title.trim()}>
        Ekle
      </Button>
    </form>
  )
}
