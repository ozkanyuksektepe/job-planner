import { useState } from 'react'
import { AlertCircle, CalendarArrowDown, CalendarCheck2, CalendarClock, History, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDayTasks, useReorderTasks, useTasks, useUpdateWithUndo } from '../lib/hooks'
import { todayKey } from '../lib/dates'
import { isClosed } from '../lib/tasks'
import Celebration from './Celebration'
import DayClose from './DayClose'
import Progress from './Progress'
import QuickAdd, { QUICK_ADD_ID } from './QuickAdd'
import TaskSection from './TaskSection'
import { Button, buttonClass, EmptyState, Spinner } from './ui'

export default function DayTasks({ date }: { date: string }) {
  const { data: tasks, isPending, error } = useDayTasks(date)
  const reorder = useReorderTasks(date)
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))

  const open = tasks?.filter((t) => !isClosed(t.status)) ?? []
  const closed = tasks?.filter((t) => isClosed(t.status)) ?? []

  return (
    <div className="space-y-6">
      {tasks && <Progress tasks={tasks} />}
      <Celebration date={date} tasks={tasks} />
      {tasks && <DayClose key={date} date={date} tasks={tasks} />}
      <QuickAdd date={date} />

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertCircle className="size-4" />
          Görevler yüklenemedi: {error.message}
        </div>
      )}

      {date === todayKey() && <OverdueTasks today={date} expanded={expanded} onToggle={toggle} />}

      {isPending ? (
        <Spinner />
      ) : tasks && tasks.length === 0 ? (
        <EmptyDay date={date} />
      ) : (
        <>
          <TaskSection
            tasks={open}
            context="day"
            expanded={expanded}
            onToggle={toggle}
            onReorder={(ids) => reorder.mutate(ids)}
          />
          <TaskSection
            title="Kapananlar"
            tasks={closed}
            context="day"
            expanded={expanded}
            onToggle={toggle}
            collapsible
          />
        </>
      )}
    </div>
  )
}

/** Open tasks from earlier days, shown on today's page with a way to bring them all to today. */
function OverdueTasks({
  today,
  expanded,
  onToggle,
}: {
  today: string
  expanded: number | null
  onToggle: (id: number) => void
}) {
  const { data: overdue } = useTasks({ overdue: today })
  const updateWithUndo = useUpdateWithUndo()
  if (!overdue?.length) return null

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
