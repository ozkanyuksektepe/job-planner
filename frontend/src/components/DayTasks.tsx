import { useState } from 'react'
import { AlertCircle, ChevronRight, ListTodo } from 'lucide-react'
import { useIsMutating } from '@tanstack/react-query'
import { useDayTasks } from '../lib/hooks'
import { isClosed } from '../lib/tasks'
import QuickAdd from './QuickAdd'
import TaskItem from './TaskItem'

export default function DayTasks({ date }: { date: string }) {
  const { data: tasks, isPending, error } = useDayTasks(date)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [showClosed, setShowClosed] = useState(true)
  const saving = useIsMutating() > 0

  const open = tasks?.filter((t) => !isClosed(t.status)) ?? []
  const closed = tasks?.filter((t) => isClosed(t.status)) ?? []
  const counted = tasks?.filter((t) => t.status !== 'cancelled') ?? []
  const done = counted.filter((t) => t.status === 'done').length
  const drafts = open.filter((t) => t.status === 'draft').length
  const pct = counted.length ? Math.round((done / counted.length) * 100) : 0

  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))

  return (
    <div className="space-y-5">
      {counted.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="font-medium text-slate-700">
              {done} / {counted.length} tamamlandı
            </span>
            {drafts > 0 && (
              <span className="text-amber-700">
                {drafts} görev onay bekliyor
              </span>
            )}
            <span className="ml-auto text-xs text-slate-400">{saving ? 'Kaydediliyor…' : `%${pct}`}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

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
          {open.length > 0 && (
            <ul className="space-y-2">
              {open.map((t) => (
                <TaskItem key={t.id} task={t} date={date} expanded={expanded === t.id} onToggle={() => toggle(t.id)} />
              ))}
            </ul>
          )}

          {closed.length > 0 && (
            <section>
              <button
                onClick={() => setShowClosed((v) => !v)}
                className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-600"
                aria-expanded={showClosed}
              >
                <ChevronRight className={`size-4 transition-transform ${showClosed ? 'rotate-90' : ''}`} />
                Kapananlar ({closed.length})
              </button>
              {showClosed && (
                <ul className="space-y-2">
                  {closed.map((t) => (
                    <TaskItem
                      key={t.id}
                      task={t}
                      date={date}
                      expanded={expanded === t.id}
                      onToggle={() => toggle(t.id)}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}
