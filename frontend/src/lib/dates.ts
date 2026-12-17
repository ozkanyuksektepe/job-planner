// Date helpers. All dates are local calendar days formatted as YYYY-MM-DD;
// never go through toISOString(), which converts to UTC and can shift the day.

const pad = (n: number) => String(n).padStart(2, '0')

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Parses YYYY-MM-DD as a local date; returns null if invalid. */
export function parseKey(key: string | undefined | null): Date | null {
  if (!key) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return toKey(d) === key ? d : null
}

export function todayKey(): string {
  return toKey(new Date())
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

/** Month key used in the URL: YYYY-MM */
export function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** Parses YYYY-MM into the first day of that month; returns null if invalid. */
export function parseMonthKey(key: string | null): Date | null {
  if (!key) return null
  const m = /^(\d{4})-(\d{2})$/.exec(key)
  if (!m) return null
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  return new Date(Number(m[1]), month - 1, 1)
}

/** Monday-first index: Monday = 0 … Sunday = 6 */
function weekdayIndex(d: Date): number {
  return (d.getDay() + 6) % 7
}

/** Always 6 weeks (42 days) so the grid height does not jump between months. */
export function monthGrid(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = addDays(first, -weekdayIndex(first))
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

/** Monday of the week that contains d. */
export function startOfWeek(d: Date): Date {
  return addDays(d, -weekdayIndex(d))
}

export function isWeekend(d: Date): boolean {
  return weekdayIndex(d) >= 5
}

const monthYearFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' })
const longDateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
const weekdayFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long' })

export const formatMonthYear = (d: Date) => monthYearFmt.format(d)
export const formatLongDate = (d: Date) => longDateFmt.format(d)
export const formatWeekday = (d: Date) => weekdayFmt.format(d)

export const WEEKDAY_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']

/** "Bugün", "Yarın", "Dün" or null */
export function relativeDayLabel(d: Date): string | null {
  const diff = Math.round((d.getTime() - parseKey(todayKey())!.getTime()) / 86_400_000)
  if (diff === 0) return 'Bugün'
  if (diff === 1) return 'Yarın'
  if (diff === -1) return 'Dün'
  return null
}

const shortFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' })
const shortYearFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })

/** "20 Ara Paz", or "20 Ara 2027" outside the current year. */
export function formatShortDate(d: Date): string {
  return d.getFullYear() === new Date().getFullYear() ? shortFmt.format(d) : shortYearFmt.format(d)
}
