import { useState } from 'react'
import { AlertCircle, ListTodo } from 'lucide-react'
import { useDayTasks, useReorderTasks } from '../lib/hooks'
import { isClosed } from '../lib/tasks'
import Progress from './Progress'
import QuickAdd from './QuickAdd'
import TaskSection from './TaskSection'
import { EmptyState, Spinner } from './ui'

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
      <QuickAdd date={date} />

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertCircle className="size-4" />
          Görevler yüklenemedi: {error.message}
        </div>
      )}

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
