import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, NotebookText } from 'lucide-react'
import Layout from '../components/Layout'
import DayTasks from '../components/DayTasks'
import DayNote, { DayNoteButton, NOTE_HASH } from '../components/DayNote'
import { TaskViewSwitch, useTaskView } from '../components/TaskBoard'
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
import { isTypingTarget } from '../lib/palette'

export default function DayPage() {
  const { date } = useParams()
  const navigate = useNavigate()
  const day = parseKey(date)

  // ← / → move one day, T jumps to today, N focuses the new-task input.
  useEffect(() => {
    if (!day) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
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

  const [view, setView] = useTaskView('jobplanner.dayView')
  // The note is out of the way until asked for: by its button, or by a link to it.
  const [note, setNote] = useState<{ date: string | null; open: boolean }>({ date: null, open: false })
  const { hash, key: locationKey } = useLocation()
  useEffect(() => {
    if (hash === NOTE_HASH) setNote({ date: validKey, open: true })
  }, [hash, locationKey, validKey])

  if (!day) return <Navigate to="/" replace />

  const key = toKey(day)
  const noteOpen = note.date === key && note.open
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
            <>
              <TaskViewSwitch view={view} onChange={setView} day />
              <DayNoteButton date={key} open={noteOpen} onToggle={() => setNote({ date: key, open: !noteOpen })} />
              <Link to="/notlar" className={buttonClass('secondary', 'md')}>
                <NotebookText className="size-4" />
                Notlara git
              </Link>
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
            </>
          }
        />

        <div className="mb-8">
          <WeekStrip day={day} />
        </div>

        {note.date === key && (
          <div className={cn('mb-8', !noteOpen && 'hidden')}>
            <DayNote date={key} open={noteOpen} onClose={() => setNote({ date: key, open: false })} />
          </div>
        )}

        <DayTasks key={key} date={key} view={view} />
      </Page>
    </Layout>
  )
}
