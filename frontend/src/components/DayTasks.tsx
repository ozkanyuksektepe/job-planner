import { useState } from 'react'
import { AlertCircle, CalendarArrowDown, ListTodo } from 'lucide-react'
import { useDayTasks, useReorderTasks, useTasks, useUpdateWithUndo } from '../lib/hooks'
import { todayKey } from '../lib/dates'
import { isClosed } from '../lib/tasks'
import Celebration from './Celebration'
import DayClose from './DayClose'
import Progress from './Progress'
import QuickAdd from './QuickAdd'
import TaskSection from './TaskSection'
import { Button, EmptyState, Spinner } from './ui'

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
        <EmptyState icon={ListTodo} title="Bu gün için görev yok">
          Yukarıdan ilk görevi ekleyin. Yeni görevler <b className="font-medium text-zinc-700">Taslak</b> olarak
          başlar; onaylayıp takibe alırsınız.
        </EmptyState>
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
