import type { Repeat, TaskStatus } from './api'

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
const weekdayFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long' })

/** Repeat choices in words; weekly and monthly follow the given day ("Her pazartesi", "Her ayın 14. günü"). */
export function repeatLabel(repeat: Repeat, day: Date): string {
  switch (repeat) {
    case 'daily':
      return 'Her gün'
    case 'weekdays':
      return 'Hafta içi her gün'
    case 'weekly':
      return `Her ${weekdayFmt.format(day).toLocaleLowerCase('tr-TR')}`
    case 'monthly':
      return `Her ayın ${day.getDate()}. günü`
  }
}

export const REPEATS: Repeat[] = ['daily', 'weekdays', 'weekly', 'monthly']

/** Left bar on open task rows: only medium and high priority get one. */
export const PRIORITY_BAR = ['', '', 'bg-amber-400', 'bg-rose-500']

export const isClosed = (s: TaskStatus) => s === 'done' || s === 'cancelled'

/** From this many postponements an open task shows how often it was put off… */
export const POSTPONE_SHOW = 2
/** …and from this many it is flagged: worth splitting up or dropping. */
export const POSTPONE_WARN = 4
