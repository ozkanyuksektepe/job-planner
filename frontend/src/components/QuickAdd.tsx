import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useCreateTask } from '../lib/hooks'

export const QUICK_ADD_ID = 'quick-add'

export default function QuickAdd({ date }: { date: string }) {
  const [title, setTitle] = useState('')
  const create = useCreateTask()

  const submit = () => {
    const t = title.trim()
    if (!t) return
    // Clear right away so the next task can be typed while this one saves;
    // put the text back if saving fails and nothing new was typed.
    setTitle('')
    create.mutate({ title: t, plan_date: date }, { onError: () => setTitle((cur) => cur || t) })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100"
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
        className="min-w-0 flex-1 bg-transparent py-1 text-sm text-slate-800 outline-none placeholder:text-slate-400"
      />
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
