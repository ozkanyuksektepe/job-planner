import { useState } from 'react'
import { AlertCircle, CalendarArrowDown, CalendarCheck2, CalendarClock, History, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDayTasks, useReorderTasks, useTasks, useUpdateWithUndo } from '../lib/hooks'
import type { Task } from '../lib/api'
import { todayKey } from '../lib/dates'
import { isClosed } from '../lib/tasks'
import Celebration from './Celebration'
import DayClose from './DayClose'
import DayLoad from './DayLoad'
import DayTimeline, { timelineTasks } from './DayTimeline'
import DueSoon from './DueSoon'
import Progress from './Progress'
import QuickAdd, { QUICK_ADD_ID } from './QuickAdd'
import { SelectionProvider } from './Selection'
import { OpenTaskFromUrl, TaskCursorProvider } from './TaskCursor'
import TaskBoard, { boardColumns, type TaskView } from './TaskBoard'
import TaskSection from './TaskSection'
import { Button, buttonClass, Columns, EmptyState, Spinner } from './ui'

/**
 * The day's tasks. The day's summary and the add box take the full width; below them the open
 * tasks with the closed ones beside them, all of them as a board, or by the hour.
 */
export default function DayTasks({ date, view }: { date: string; view: TaskView }) {
  const { data: tasks, isPending, error } = useDayTasks(date)
  const reorder = useReorderTasks(date)
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))
  const [dialogOpen, setDialogOpen] = useState<number | null>(null)

  const board = view === 'board'
  const list = tasks ?? []
  const open = list.filter((t) => !isClosed(t.status))
  const closed = list.filter((t) => isClosed(t.status))
  const cancelled = list.filter((t) => t.status === 'cancelled')
  const timeline = timelineTasks(list)
  const isToday = date === todayKey()
  const { data: overdueData } = useTasks({ overdue: date }, isToday)
  const overdue = isToday ? (overdueData ?? []) : []
  // In the order shown, so a Shift-click picks what lies between.
  const shown = board
    ? [...boardColumns(list).flatMap((c) => c.tasks), ...cancelled]
    : view === 'time'
      ? timeline.shown
      : [...open, ...closed]

  const closedSection = (
    <TaskSection
      title="Kapananlar"
      tasks={closed}
      context="day"
      expanded={expanded}
      onToggle={toggle}
      collapsible
      selectToggle={open.length === 0}
    />
  )

  return (
    <SelectionProvider key={date} ids={[...overdue, ...shown].map((t) => t.id)}>
      <TaskCursorProvider key={date}>
        <OpenTaskFromUrl
          // Called with the first render's values, before the tasks are loaded: it cannot look the task up.
          // The row opens if there is one (overdue, cancelled), else the dialog of the board or the timeline.
          open={(id) => {
            setExpanded(id)
            if (view !== 'list') setDialogOpen(id)
          }}
        />
        <div className="space-y-6">
          {list.length > 0 && (
            <div className="space-y-3">
              <Progress tasks={list} />
              <DayLoad tasks={list} isToday={isToday} />
            </div>
          )}
          <Celebration date={date} tasks={tasks} />
          {tasks && <DayClose key={date} date={date} tasks={tasks} />}
          {isToday && <DueSoon today={date} />}
          <QuickAdd date={date} />

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <AlertCircle className="size-4" />
              Görevler yüklenemedi: {error.message}
            </div>
          )}

          {overdue.length > 0 && <OverdueTasks today={date} overdue={overdue} expanded={expanded} onToggle={toggle} />}

          {isPending ? (
            <Spinner />
          ) : view === 'time' ? (
            <>
              <DayTimeline date={date} tasks={list} isToday={isToday} openId={dialogOpen} onOpen={setDialogOpen} />
              <TaskSection
                title="Diğer kapananlar"
                tasks={timeline.rest}
                context="day"
                expanded={expanded}
                onToggle={toggle}
                collapsible
              />
            </>
          ) : tasks && tasks.length === 0 ? (
            <EmptyDay date={date} />
          ) : board ? (
            <>
              <TaskBoard tasks={list} context="day" openId={dialogOpen} onOpen={setDialogOpen} />
              <TaskSection
                title="İptal edilenler"
                tasks={cancelled}
                context="day"
                expanded={expanded}
                onToggle={toggle}
                collapsible
              />
            </>
          ) : open.length === 0 ? (
            closedSection
          ) : (
            <Columns
              main={
                <TaskSection
                  title="Yapılacaklar"
                  tasks={open}
                  context="day"
                  expanded={expanded}
                  onToggle={toggle}
                  onReorder={(ids) => reorder.mutate(ids)}
                  selectToggle
                />
              }
              aside={closed.length > 0 && closedSection}
            />
          )}
        </div>
      </TaskCursorProvider>
    </SelectionProvider>
  )
}

/** Open tasks from earlier days, shown on today's page with a way to bring them all to today. */
function OverdueTasks({
  today,
  overdue,
  expanded,
  onToggle,
}: {
  today: string
  overdue: Task[]
  expanded: number | null
  onToggle: (id: number) => void
}) {
  const updateWithUndo = useUpdateWithUndo()

  return (
    <TaskSection
      title={<span className="text-rose-600">Gecikenler</span>}
      tasks={overdue}
      context="approval"
      expanded={expanded}
      onToggle={onToggle}
      collapsible
      action={
        <Button
          size="sm"
          variant="ghost"
          icon={CalendarArrowDown}
          onClick={() =>
            updateWithUndo(overdue, { plan_date: today }, `${overdue.length} görev bugüne taşındı`)
          }
        >
          Hepsini bugüne taşı
        </Button>
      }
    />
  )
}

/** No tasks on this day: what to do depends on whether it is today, ahead or past. */
function EmptyDay({ date }: { date: string }) {
  const today = todayKey()
  const addButton = (
    <Button variant="primary" icon={Plus} onClick={() => document.getElementById(QUICK_ADD_ID)?.focus()}>
      Görev ekle
    </Button>
  )
  if (date === today) {
    return (
      <EmptyState icon={CalendarCheck2} title="Bugün için plan yok" action={addButton}>
        Güne bir görevle başlayın. Kutuya yazıp Enter'a basın; <b className="font-medium text-zinc-700">yarın</b>,{' '}
        <b className="font-medium text-zinc-700">#proje</b>, <b className="font-medium text-zinc-700">!yüksek</b> gibi
        kelimeleri de anlar.
      </EmptyState>
    )
  }
  if (date > today) {
    return (
      <EmptyState icon={CalendarClock} title="Bu gün için henüz plan yok" action={addButton}>
        Şimdiden görev ekleyin ya da takvimde bir görevi bu güne sürükleyin.
      </EmptyState>
    )
  }
  return (
    <EmptyState
      icon={History}
      title="Bu güne görev planlanmamış"
      action={
        <Link to={`/gun/${today}`} className={buttonClass('secondary', 'md')}>
          Bugüne git
        </Link>
      }
    >
      Geçmiş bir güne de not ya da görev ekleyebilirsiniz.
    </EmptyState>
  )
}
