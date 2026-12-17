import { useIsMutating } from '@tanstack/react-query'
import type { Task } from '../lib/api'

/** "x / y tamamlandı" with a bar; cancelled tasks are not counted. Hidden when empty. */
export default function Progress({ tasks }: { tasks: Task[] }) {
  const saving = useIsMutating() > 0
  const counted = tasks.filter((t) => t.status !== 'cancelled')
  if (counted.length === 0) return null

  const done = counted.filter((t) => t.status === 'done').length
  const drafts = counted.filter((t) => t.status === 'draft').length
  const pct = Math.round((done / counted.length) * 100)

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-medium text-slate-700">
          {done} / {counted.length} tamamlandı
        </span>
        {drafts > 0 && <span className="text-amber-700">{drafts} görev onay bekliyor</span>}
        <span className="ml-auto text-xs text-slate-400">{saving ? 'Kaydediliyor…' : `%${pct}`}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
