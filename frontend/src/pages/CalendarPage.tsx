import { useEffect, useMemo, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChartColumn, ChevronLeft, ChevronRight, FolderKanban, Inbox, NotebookPen, Search } from 'lucide-react'
import { useCalendar, useDraftTasks } from '../lib/hooks'
import {
  WEEKDAY_SHORT,
  addMonths,
  isWeekend,
  monthGrid,
  parseMonthKey,
  toKey,
  toMonthKey,
  todayKey,
} from '../lib/dates'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { cn, Kbd } from '../components/ui'

const monthNameFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long' })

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
    <div className="flex h-full flex-col">
      {/* top bar */}
      <header className="border-b border-zinc-200/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <Logo />
            <span className="text-[15px] font-semibold tracking-tight text-zinc-900">jobPlanner</span>
          </Link>

          <nav className="ml-auto flex items-center gap-0.5">
            <TopLink to="/onay" label="Onay bekleyenler" icon={<Inbox className="size-4" />}>
              Onay bekleyenler
              {!!drafts?.length && (
                <span className="rounded-md bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-700 tabular-nums">
                  {drafts.length}
                </span>
              )}
            </TopLink>
            <TopLink to="/projeler" label="Projeler" icon={<FolderKanban className="size-4" />}>
              Projeler
            </TopLink>
            <TopLink to="/notlar" label="Notlar" icon={<NotebookPen className="size-4" />}>
              Notlar
            </TopLink>
            <TopLink to="/istatistik" label="İstatistikler" icon={<ChartColumn className="size-4" />}>
              İstatistikler
            </TopLink>
          </nav>

          <Link
            to="/ara"
            className="hidden h-8 w-52 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 text-[13px] text-zinc-400 shadow-xs transition-colors hover:border-zinc-300 hover:text-zinc-600 md:flex"
          >
            <Search className="size-3.5" />
            <span className="flex-1">Ara…</span>
            <Kbd>⌘K</Kbd>
          </Link>
        </div>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-4 pt-8 pb-6 sm:px-8">
        <div className="mb-5 flex items-end gap-4">
          <h1 className="mr-auto text-3xl font-semibold tracking-tight text-zinc-900 capitalize">
            {monthNameFmt.format(month)} <span className="font-normal text-zinc-400">{month.getFullYear()}</span>
          </h1>

          <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 shadow-xs">
            <button
              onClick={() => goMonth(addMonths(month, -1))}
              className="flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              aria-label="Önceki ay"
              title="Önceki ay (←)"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              onClick={() => goMonth(new Date())}
              disabled={isCurrentMonth}
              className="h-8 rounded-md px-3 text-[13px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:text-zinc-400 disabled:hover:bg-transparent"
              title="Bugüne dön (T)"
            >
              Bugün
            </button>
            <button
              onClick={() => goMonth(addMonths(month, 1))}
              className="flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              aria-label="Sonraki ay"
              title="Sonraki ay (→)"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-card">
          <div className="grid grid-cols-7 border-b border-zinc-200/70">
            {WEEKDAY_SHORT.map((w, i) => (
              <div
                key={w}
                className={cn(
                  'px-3 py-2.5 text-[11px] font-semibold tracking-wider uppercase',
                  i >= 5 ? 'text-zinc-300' : 'text-zinc-400',
                )}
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
              const pct = s && s.total > 0 ? (s.done / s.total) * 100 : 0
              const allDone = s && s.total > 0 && s.done === s.total

              return (
                <Link
                  key={key}
                  to={`/gun/${key}`}
                  className={cn(
                    'group relative flex min-h-24 flex-col border-zinc-100 p-2.5 outline-none transition-colors',
                    i % 7 !== 6 && 'border-r',
                    i < 35 && 'border-b',
                    inMonth && isWeekend(d) && 'bg-zinc-50/50',
                    !inMonth && 'bg-zinc-50/80',
                    'hover:bg-zinc-50 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset',
                  )}
                  aria-label={key}
                  aria-current={isToday ? 'date' : undefined}
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={cn(
                        'flex size-7 items-center justify-center rounded-full text-[13px] tabular-nums',
                        isToday
                          ? 'bg-accent-600 font-semibold text-on-color shadow-xs'
                          : inMonth
                            ? 'font-medium text-zinc-700 group-hover:bg-white group-hover:shadow-xs'
                            : 'text-zinc-300',
                      )}
                    >
                      {d.getDate()}
                    </span>
                    {s?.has_note && (
                      <NotebookPen
                        className={cn('mt-1.5 mr-0.5 size-3.5 text-zinc-400', !inMonth && 'opacity-50')}
                        aria-label="Not var"
                      />
                    )}
                  </div>

                  {s && s.total > 0 && (
                    <div className={cn('mt-auto px-0.5', !inMonth && 'opacity-50')}>
                      <div
                        className={cn(
                          'mb-1 text-[11px] tabular-nums',
                          allDone ? 'font-medium text-emerald-600' : 'text-zinc-500',
                        )}
                      >
                        {s.done}/{s.total} görev
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className={cn('h-full rounded-full', allDone ? 'bg-emerald-500' : 'bg-accent-500')}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </Link>
              )
            })}
          </div>
        </div>

        <div className="mt-2 flex items-center gap-4">
          <ThemeToggle className="w-40 shrink-0" />
          <p className="flex flex-1 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span>Bir güne tıklayarak o günün planını açın</span>
            <span>
              <Kbd>←</Kbd> <Kbd>→</Kbd> ay değiştirir
            </span>
            <span>
              <Kbd>T</Kbd> bugün
            </span>
          </p>
          {/* balances the toggle so the hints stay centered */}
          <span className="hidden w-40 shrink-0 md:block" aria-hidden />
        </div>
      </div>
    </div>
  )
}

function TopLink({ to, icon, label, children }: { to: string; icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-label={label}
      title={label}
      className="inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 [&>svg]:text-zinc-400"
    >
      {icon}
      <span className="hidden items-center gap-1.5 lg:inline-flex">{children}</span>
    </Link>
  )
}
