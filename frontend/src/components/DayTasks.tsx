import { useState } from 'react'
import { AlertCircle, ListTodo } from 'lucide-react'
import { useDayTasks, useReorderTasks } from '../lib/hooks'
import { isClosed } from '../lib/tasks'
import Progress from './Progress'
import QuickAdd from './QuickAdd'
import TaskSection from './TaskSection'

export default function DayTasks({ date }: { date: string }) {
  const { data: tasks, isPending, error } = useDayTasks(date)
  const reorder = useReorderTasks(date)
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))

  const open = tasks?.filter((t) => !isClosed(t.status)) ?? []
  const closed = tasks?.filter((t) => isClosed(t.status)) ?? []

  return (
    <div className="space-y-5">
      {tasks && <Progress tasks={tasks} />}
      <QuickAdd date={date} />

      {error && (
        <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertCircle className="size-4" />
          Görevler yüklenemedi: {error.message}
        </div>
      )}

      {isPending ? (
        <p className="py-8 text-center text-sm text-slate-400">Yükleniyor…</p>
      ) : tasks && tasks.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center">
          <ListTodo className="mx-auto size-9 text-slate-300" />
          <h2 className="mt-3 font-medium text-slate-700">Bu gün için görev yok</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            Yukarıdan ilk görevi ekleyin. Yeni görevler <b>Taslak</b> olarak başlar; onaylayıp takibe alırsınız.
          </p>
        </section>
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
