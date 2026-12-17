import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CalendarCheck, ChevronLeft, ChevronRight, FolderKanban, Inbox, NotebookPen, ChartColumn, Search } from 'lucide-react'
import { useCalendar, useDraftTasks } from '../lib/hooks'
import {
  WEEKDAY_SHORT,
  addMonths,
  formatMonthYear,
  isWeekend,
  monthGrid,
  parseMonthKey,
  toKey,
  toMonthKey,
  todayKey,
} from '../lib/dates'

export default function CalendarPage() {
  const [params, setParams] = useSearchParams()

  const today = todayKey()
  const month = parseMonthKey(params.get('ay')) ?? addMonths(new Date(), 0)
  const monthKey = toMonthKey(month)
  const isCurrentMonth = monthKey === today.slice(0, 7)

  const days = useMemo(() => monthGrid(parseMonthKey(monthKey)!), [monthKey])
  const from = toKey(days[0])
  const to = toKey(days[days.length - 1])

  const { data: summary } = useCalendar(from, to)
  const { data: drafts } = useDraftTasks()
  const byDate = useMemo(() => new Map(summary?.map((s) => [s.date, s])), [summary])

  const goMonth = (d: Date) => {
    const key = toMonthKey(d)
    setParams(key === today.slice(0, 7) ? {} : { ay: key }, { replace: true })
  }

  // ← / → change month, T jumps to today.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === 'ArrowLeft') goMonth(addMonths(month, -1))
      else if (e.key === 'ArrowRight') goMonth(addMonths(month, 1))
      else if (e.key === 't' || e.key === 'T') goMonth(new Date())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col px-4 py-6 sm:px-8">
      <header className="mb-5 space-y-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2.5">
            <CalendarCheck className="size-7 text-indigo-600" />
            <span className="text-lg font-semibold tracking-tight text-slate-900">jobPlanner</span>
          </div>
          <nav className="flex flex-wrap items-center gap-1 text-sm font-medium">
            <Link
              to="/onay"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm"
            >
              <Inbox className="size-4" />
              Onay bekleyenler
              {!!drafts?.length && (
                <span className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-700">
                  {drafts.length}
                </span>
              )}
            </Link>
            <Link
              to="/notlar"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm"
            >
              <NotebookPen className="size-4" />
              Notlar
            </Link>
            <Link
              to="/istatistik"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm"
            >
              <ChartColumn className="size-4" />
              İstatistikler
            </Link>
            <Link
              to="/ara"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm"
              title="Ara (⌘K)"
            >
              <Search className="size-4" />
              Ara
            </Link>
            <Link
              to="/projeler"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm"
            >
              <FolderKanban className="size-4" />
              Projeler
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold capitalize text-slate-900">{formatMonthYear(month)}</h1>

        <div className="flex items-center gap-1">
          <button
            onClick={() => goMonth(addMonths(month, -1))}
            className="rounded-lg p-2 text-slate-600 hover:bg-white hover:shadow-sm"
            aria-label="Önceki ay"
            title="Önceki ay (←)"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            onClick={() => goMonth(new Date())}
            disabled={isCurrentMonth}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            title="Bugüne dön (T)"
          >
            Bugün
          </button>
          <button
            onClick={() => goMonth(addMonths(month, 1))}
            className="rounded-lg p-2 text-slate-600 hover:bg-white hover:shadow-sm"
            aria-label="Sonraki ay"
            title="Sonraki ay (→)"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
          {WEEKDAY_SHORT.map((w, i) => (
            <div
              key={w}
              className={`py-2.5 text-center text-xs font-semibold uppercase tracking-wide ${
                i >= 5 ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {w}
            </div>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-7 grid-rows-6">
          {days.map((d, i) => {
            const key = toKey(d)
            const inMonth = d.getMonth() === month.getMonth()
            const isToday = key === today
            const s = byDate.get(key)
            const allDone = s && s.total > 0 && s.done === s.total

            return (
              <Link
                key={key}
                to={`/gun/${key}`}
                className={[
                  'group relative flex min-h-20 flex-col gap-1 border-slate-100 p-2 outline-none transition-colors',
                  i % 7 !== 6 && 'border-r',
                  i < 35 && 'border-b',
                  inMonth ? (isWeekend(d) ? 'bg-slate-50/50' : 'bg-white') : 'bg-slate-50/80',
                  'hover:bg-indigo-50/70 focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400',
                  isToday && 'bg-indigo-50/60',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={key}
                aria-current={isToday ? 'date' : undefined}
              >
                <span
                  className={[
                    'flex size-7 items-center justify-center rounded-full text-sm',
                    isToday
                      ? 'bg-indigo-600 font-semibold text-white shadow-sm'
                      : inMonth
                        ? 'font-medium text-slate-700 group-hover:text-indigo-700'
                        : 'text-slate-300',
                  ].join(' ')}
                >
                  {d.getDate()}
                </span>

                {s?.has_note && (
                  <NotebookPen
                    className={`absolute top-2.5 right-2.5 size-3.5 text-amber-500 ${inMonth ? '' : 'opacity-50'}`}
                    aria-label="Not var"
                  />
                )}

                {s && s.total > 0 && (
                  <span
                    className={`mt-auto inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ${
                      allDone ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'
                    } ${inMonth ? '' : 'opacity-50'}`}
                  >
                    {s.done}/{s.total} görev
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      </div>

      <p className="mt-3 text-center text-xs text-slate-400">
        Bir güne tıklayarak o günün planını açın · ← → ay değiştirir · T bugüne döner
      </p>
    </div>
  )
}
