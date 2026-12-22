import type { RepeatRule, Task, TaskStatus } from './api'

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

const monthFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long' })

/** ISO weekday of a day: Monday 1 … Sunday 7. */
export const isoWeekday = (d: Date) => d.getDay() || 7

/** Weekday names by ISO number, short (for buttons) and as words. */
export const WEEKDAY_SHORT = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const WEEKDAY_NAME = ['', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi', 'pazar']
/** "ayın son cuması": the weekday with its possessive ending. */
const WEEKDAY_OF = ['', 'pazartesisi', 'salısı', 'çarşambası', 'perşembesi', 'cuması', 'cumartesisi', 'pazarı']

const listWords = (xs: string[]) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ve ${xs[xs.length - 1]}`

const weekOfMonth = (n: number) => (n === -1 ? 'son' : n === 1 ? 'ilk' : `${n}.`)

/** The task's series rule, or null when it does not repeat. */
export function ruleOf(task: Task): RepeatRule | null {
  if (!task.repeat) return null
  return {
    repeat: task.repeat,
    interval: task.repeat_interval || 1,
    weekdays: task.repeat_weekdays ?? [],
    month_week: task.repeat_month_week ?? null,
  }
}

/** A rule in words; the series' first day `day` fills in its weekday / day of month. */
export function describeRule(r: RepeatRule, day: Date): string {
  const n = r.interval || 1
  switch (r.repeat) {
    case 'daily':
      return n === 1 ? 'Her gün' : `${n} günde bir`
    case 'weekdays':
      return 'Hafta içi her gün'
    case 'weekly': {
      const days = r.weekdays.length ? r.weekdays : [isoWeekday(day)]
      if (days.length === 5 && days.every((d) => d <= 5))
        return n === 1 ? 'Hafta içi her gün' : `${n} haftada bir, hafta içi her gün`
      if (days.length === 7) return n === 1 ? 'Her gün' : `${n} haftada bir, her gün`
      const names = listWords(days.map((d) => WEEKDAY_NAME[d]))
      return n === 1 ? `Her ${names}` : `${n} haftada bir ${names}`
    }
    case 'monthly': {
      if (n === 12 && r.month_week == null) return `Her yıl ${day.getDate()} ${monthFmt.format(day)}`
      const on =
        r.month_week == null
          ? `${day.getDate()}. günü`
          : `${weekOfMonth(r.month_week)} ${WEEKDAY_OF[isoWeekday(day)]}`
      return n === 1 ? `Her ayın ${on}` : `${n} ayda bir, ayın ${on}`
    }
  }
}

/** Week of the month a day falls in (1–5), and whether it is that weekday's last one. */
export function monthWeekOf(day: Date) {
  const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate()
  return { week: Math.ceil(day.getDate() / 7), isLast: day.getDate() + 7 > last }
}

/** Stable key of a rule, to compare rules and to use as a select value. */
export const ruleKey = (r: RepeatRule) =>
  [r.repeat, r.interval || 1, [...r.weekdays].sort().join('.'), r.month_week ?? ''].join('|')

/** The ready-made choices for a task on `day`. */
export function presetRules(day: Date): RepeatRule[] {
  const base = { interval: 1, weekdays: [] as number[], month_week: null as number | null }
  const { week, isLast } = monthWeekOf(day)
  const out: RepeatRule[] = [
    { ...base, repeat: 'daily' },
    { ...base, repeat: 'weekdays' },
    { ...base, repeat: 'weekly' },
    { ...base, repeat: 'weekly', interval: 2 },
    { ...base, repeat: 'monthly' },
  ]
  if (week <= 4) out.push({ ...base, repeat: 'monthly', month_week: week })
  if (isLast) out.push({ ...base, repeat: 'monthly', month_week: -1 })
  out.push({ ...base, repeat: 'monthly', interval: 12 })
  return out
}

/** Left bar on open task rows: only medium and high priority get one. */
export const PRIORITY_BAR = ['', '', 'bg-amber-400', 'bg-rose-500']

export const isClosed = (s: TaskStatus) => s === 'done' || s === 'cancelled'

/** From this many postponements an open task shows how often it was put off… */
export const POSTPONE_SHOW = 2
/** …and from this many it is flagged: worth splitting up or dropping. */
export const POSTPONE_WARN = 4

/** Stands for the project color of tasks without a project. */
export const NO_PROJECT_COLOR = '#a1a1aa'
