import { Link } from 'react-router-dom'
import { useCalendar } from '../lib/hooks'
import { WEEKDAY_SHORT, addDays, toKey, todayKey } from '../lib/dates'
import { cn } from './ui'

/** Monday–Sunday of the shown day's week, each with its task progress; click to switch day. */
export default function WeekStrip({ day }: { day: Date }) {
  const monday = addDays(day, -((day.getDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const from = toKey(days[0])
  const to = toKey(days[6])
  const { data: summary } = useCalendar(from, to)
  const byDate = new Map(summary?.map((s) => [s.date, s]))
  const selected = toKey(day)
  const today = todayKey()

  return (
    <nav aria-label="Hafta" className="grid grid-cols-7 gap-1.5">
      {days.map((d, i) => {
        const key = toKey(d)
        const s = byDate.get(key)
        const isSelected = key === selected
        const isToday = key === today
        const allDone = !!s && s.total > 0 && s.done === s.total
        return (
          <Link
            key={key}
            to={`/gun/${key}`}
            aria-current={isSelected ? 'date' : undefined}
            className={cn(
              'flex flex-col items-center rounded-xl border px-1 pt-2 pb-2.5 transition-colors',
              isSelected
                ? 'border-zinc-900 bg-zinc-900 text-white shadow-card'
                : 'border-zinc-200/80 bg-white hover:border-zinc-300 hover:bg-zinc-50',
            )}
          >
            <span
              className={cn(
                'text-[11px] font-medium',
                isSelected ? 'text-zinc-400' : isToday ? 'text-accent-600' : 'text-zinc-500',
              )}
            >
              {isToday ? 'Bugün' : WEEKDAY_SHORT[i]}
            </span>
            <span
              className={cn(
                'mt-0.5 text-lg leading-6 font-semibold tabular-nums',
                !isSelected && (isToday ? 'text-accent-600' : 'text-zinc-900'),
              )}
            >
              {d.getDate()}
            </span>
            <span
              className={cn(
                'mt-1 text-[11px] tabular-nums',
                isSelected ? 'text-zinc-400' : allDone ? 'font-medium text-emerald-600' : 'text-zinc-400',
              )}
            >
              {s && s.total > 0 ? `${s.done}/${s.total}` : '–'}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
