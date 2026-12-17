import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useCreateTask, useProjects } from '../lib/hooks'
import { parseKey } from '../lib/dates'

export const QUICK_ADD_ID = 'quick-add'

type Props = {
  /** Fixed day for new tasks (day page). Omit to show a date picker instead. */
  date?: string
  /** Fixed project for new tasks (project page). Omit to show a project picker instead. */
  projectId?: number
}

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

  const picker =
    'shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-600 outline-none focus:border-indigo-300'

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100"
    >
      <Plus className="size-5 shrink-0 text-slate-400" />
      <input
        id={QUICK_ADD_ID}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        placeholder="Yeni görev ekle… (Enter)"
        maxLength={500}
        autoComplete="off"
        aria-invalid={create.isError || undefined}
        className="min-w-40 flex-1 bg-transparent py-1 text-sm text-slate-800 outline-none placeholder:text-slate-400"
      />

      {projectId === undefined && activeProjects.length > 0 && (
        <select
          value={pickedProject ?? ''}
          onChange={(e) => setPickedProject(e.target.value ? Number(e.target.value) : null)}
          className={picker}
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
          className={picker}
          aria-label="Tarih (boş bırakılırsa tarihsiz)"
          title="Boş bırakılırsa tarihsiz"
        />
      )}

      <button
        type="submit"
        disabled={!title.trim()}
        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40"
      >
        Ekle
      </button>
      {create.isError && <span className="shrink-0 text-xs text-rose-600">Kaydedilemedi</span>}
    </form>
  )
}
