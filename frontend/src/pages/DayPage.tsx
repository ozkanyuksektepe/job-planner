import { useEffect } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Layout from '../components/Layout'
import DayTasks from '../components/DayTasks'
import DayNote from '../components/DayNote'
import { QUICK_ADD_ID } from '../components/QuickAdd'
import {
  addDays,
  formatLongDate,
  formatWeekday,
  parseKey,
  relativeDayLabel,
  toKey,
  toMonthKey,
  todayKey,
} from '../lib/dates'

export default function DayPage() {
  const { date } = useParams()
  const navigate = useNavigate()
  const day = parseKey(date)

  // ← / → move one day, T jumps to today, N focuses the new-task input.
  useEffect(() => {
    if (!day) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable], [aria-roledescription="sortable"]')) return
      if (e.key === 'ArrowLeft') navigate(`/gun/${toKey(addDays(day, -1))}`)
      else if (e.key === 'ArrowRight') navigate(`/gun/${toKey(addDays(day, 1))}`)
      else if (e.key === 't' || e.key === 'T') navigate(`/gun/${todayKey()}`)
      else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        document.getElementById(QUICK_ADD_ID)?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!day) return <Navigate to="/" replace />

  const key = toKey(day)
  const isToday = key === todayKey()
  const rel = relativeDayLabel(day)
  const monthKey = toMonthKey(day)
  const calendarHref = monthKey === todayKey().slice(0, 7) ? '/' : `/?ay=${monthKey}`

  return (
    <Layout calendarHref={calendarHref} active="day" dayKey={key}>
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-10">
        <header className="mb-6 flex flex-wrap items-center gap-4">
          <div className="mr-auto">
            <div className="flex items-center gap-2 text-sm font-medium capitalize text-slate-500">
              {formatWeekday(day)}
              {rel && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold normal-case ${
                    isToday ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {rel}
                </span>
              )}
            </div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">{formatLongDate(day)}</h1>
          </div>

          <div className="flex items-center gap-1">
            <Link
              to={`/gun/${toKey(addDays(day, -1))}`}
              className="rounded-lg p-2 text-slate-600 hover:bg-white hover:shadow-sm"
              aria-label="Önceki gün"
              title="Önceki gün (←)"
            >
              <ChevronLeft className="size-5" />
            </Link>
            <Link
              to={`/gun/${todayKey()}`}
              aria-disabled={isToday}
              className={`rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 ${
                isToday ? 'pointer-events-none opacity-50' : ''
              }`}
              title="Bugüne git (T)"
            >
              Bugün
            </Link>
            <Link
              to={`/gun/${toKey(addDays(day, 1))}`}
              className="rounded-lg p-2 text-slate-600 hover:bg-white hover:shadow-sm"
              aria-label="Sonraki gün"
              title="Sonraki gün (→)"
            >
              <ChevronRight className="size-5" />
            </Link>
          </div>
        </header>

        <DayTasks key={key} date={key} />
        <div className="mt-8">
          <DayNote date={key} />
        </div>
      </div>
    </Layout>
  )
}
