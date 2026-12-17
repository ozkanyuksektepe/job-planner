import type { TaskStatus } from './api'

export const STATUS_LABEL: Record<TaskStatus, string> = {
  draft: 'Taslak',
  approved: 'Onaylandı',
  in_progress: 'Devam ediyor',
  done: 'Tamamlandı',
  cancelled: 'İptal',
}

export const STATUS_ORDER: TaskStatus[] = ['draft', 'approved', 'in_progress', 'done', 'cancelled']

export const STATUS_BADGE: Record<TaskStatus, string> = {
  draft: 'bg-amber-50 text-amber-700 ring-amber-200',
  approved: 'bg-sky-50 text-sky-700 ring-sky-200',
  in_progress: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  done: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled: 'bg-slate-100 text-slate-500 ring-slate-200',
}

/** The one-click "next step" in the flow draft → approved → in_progress → done. */
export const NEXT_STEP: Partial<Record<TaskStatus, { to: TaskStatus; label: string }>> = {
  draft: { to: 'approved', label: 'Onayla' },
  approved: { to: 'in_progress', label: 'Başla' },
  in_progress: { to: 'done', label: 'Tamamla' },
}

export const PRIORITY_LABEL = ['Yok', 'Düşük', 'Orta', 'Yüksek']

export const PRIORITY_COLOR = ['', 'text-sky-500', 'text-amber-500', 'text-rose-500']

export const isClosed = (s: TaskStatus) => s === 'done' || s === 'cancelled'
