import { useIsMutating } from '@tanstack/react-query'
import type { Task } from '../lib/api'
import { ProgressBar } from './ui'

/** "x / y tamamlandı" with a thin bar; cancelled tasks are not counted. Hidden when empty. */
export default function Progress({ tasks }: { tasks: Task[] }) {
  const saving = useIsMutating() > 0
  const counted = tasks.filter((t) => t.status !== 'cancelled')
  if (counted.length === 0) return null

  const done = counted.filter((t) => t.status === 'done').length
  const drafts = counted.filter((t) => t.status === 'draft').length
  const pct = Math.round((done / counted.length) * 100)

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
        <span className="text-zinc-500">
          <span className="font-semibold text-zinc-900 tabular-nums">
            {done}/{counted.length}
          </span>{' '}
          tamamlandı
        </span>
        {drafts > 0 && (
          <span className="inline-flex items-center gap-1.5 text-zinc-500">
            <span className="size-1.5 rounded-full bg-amber-400" />
            {drafts} onay bekliyor
          </span>
        )}
        <span className={pct === 100 && !saving ? 'ml-auto text-xs font-medium text-emerald-600' : 'ml-auto text-xs text-zinc-400 tabular-nums'}>
          {saving ? 'Kaydediliyor…' : pct === 100 ? 'Hepsi tamamlandı ✓' : `%${pct}`}
        </span>
      </div>
      <ProgressBar value={pct} color={pct === 100 ? 'var(--color-emerald-500)' : undefined} />
    </div>
  )
}
