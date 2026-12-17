import type { TaskStatus } from './api'

export const STATUS_LABEL: Record<TaskStatus, string> = {
  draft: 'Taslak',
  approved: 'Onaylandı',
  in_progress: 'Devam ediyor',
  done: 'Tamamlandı',
  cancelled: 'İptal',
}

export const STATUS_ORDER: TaskStatus[] = ['draft', 'approved', 'in_progress', 'done', 'cancelled']

/** Status is shown as a colored dot next to plain text; color never carries meaning alone. */
export const STATUS_DOT: Record<TaskStatus, string> = {
  draft: 'bg-amber-400',
  approved: 'bg-sky-500',
  in_progress: 'bg-indigo-500',
  done: 'bg-emerald-500',
  cancelled: 'bg-zinc-300',
}

/** The one-click "next step" in the flow draft → approved → in_progress → done. */
export const NEXT_STEP: Partial<Record<TaskStatus, { to: TaskStatus; label: string }>> = {
  draft: { to: 'approved', label: 'Onayla' },
  approved: { to: 'in_progress', label: 'Başla' },
  in_progress: { to: 'done', label: 'Tamamla' },
}

export const PRIORITY_LABEL = ['Yok', 'Düşük', 'Orta', 'Yüksek']

export const PRIORITY_COLOR = ['', 'text-zinc-400', 'text-amber-500', 'text-rose-500']

export const isClosed = (s: TaskStatus) => s === 'done' || s === 'cancelled'
