import { useEffect } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, NotebookText } from 'lucide-react'
import Layout from '../components/Layout'
import DayTasks from '../components/DayTasks'
import DayNote from '../components/DayNote'
import WeekStrip from '../components/WeekStrip'
import { QUICK_ADD_ID } from '../components/QuickAdd'
import { buttonClass, cn, Page, PageHeader } from '../components/ui'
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
import { rememberDay } from '../lib/lastDay'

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

  // Remember this day so "Günün planı" in the menu comes back to it from other pages.
  const validKey = day ? toKey(day) : null
  useEffect(() => {
    if (validKey) rememberDay(validKey)
  }, [validKey])

  if (!day) return <Navigate to="/" replace />

  const key = toKey(day)
  const isToday = key === todayKey()
  const rel = relativeDayLabel(day)
  const monthKey = toMonthKey(day)
  const calendarHref = monthKey === todayKey().slice(0, 7) ? '/' : `/?ay=${monthKey}`

  return (
    <Layout calendarHref={calendarHref} active="day" dayKey={key}>
      <Page split>
        <PageHeader
          eyebrow={
            <span className="flex items-center gap-2">
              <span className="capitalize">{formatWeekday(day)}</span>
              {rel && (
                <span
                  className={cn(
                    'rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
                    isToday ? 'bg-accent-50 text-accent-700' : 'bg-zinc-100 text-zinc-600',
                  )}
                >
                  {rel}
                </span>
              )}
            </span>
          }
          title={formatLongDate(day)}
          actions={
            <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 shadow-xs">
              <Link
                to={`/gun/${toKey(addDays(day, -1))}`}
                className="flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                aria-label="Önceki gün"
                title="Önceki gün (←)"
              >
                <ChevronLeft className="size-4" />
              </Link>
              <Link
                to={`/gun/${todayKey()}`}
                aria-disabled={isToday}
                className={cn(
                  'flex h-8 items-center rounded-md px-3 text-[13px] font-medium text-zinc-700 hover:bg-zinc-100',
                  isToday && 'pointer-events-none text-zinc-400',
                )}
                title="Bugüne git (T)"
              >
                Bugün
              </Link>
              <Link
                to={`/gun/${toKey(addDays(day, 1))}`}
                className="flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                aria-label="Sonraki gün"
                title="Sonraki gün (→)"
              >
                <ChevronRight className="size-4" />
              </Link>
            </div>
          }
        />

        <div className="mb-8">
          <WeekStrip day={day} />
        </div>

        <DayTasks key={key} date={key} aside={
            <div>
              <div className="mb-2 flex justify-end">
                <Link to="/notlar" className={buttonClass('secondary', 'sm')}>
                  <NotebookText className="size-3.5" />
                  Notlara git
                </Link>
              </div>
              <DayNote date={key} />
            </div>
          } />
      </Page>
    </Layout>
  )
}
