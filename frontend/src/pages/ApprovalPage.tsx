import { useState } from 'react'
import { CheckCheck, Inbox } from 'lucide-react'
import Layout from '../components/Layout'
import QuickAdd from '../components/QuickAdd'
import TaskSection from '../components/TaskSection'
import { useDraftTasks, useUpdateTask } from '../lib/hooks'
import { todayKey } from '../lib/dates'

/** Every draft task, across days and projects, waiting to be approved. */
export default function ApprovalPage() {
  const { data: drafts, isPending } = useDraftTasks()
  const update = useUpdateTask()
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))

  const today = todayKey()
  const list = drafts ?? []
  const groups = [
    { title: 'Tarihi geçmiş', tasks: list.filter((t) => t.plan_date != null && t.plan_date < today) },
    { title: 'Bugün', tasks: list.filter((t) => t.plan_date === today) },
    { title: 'Yaklaşan', tasks: list.filter((t) => t.plan_date != null && t.plan_date > today) },
    { title: 'Tarihsiz', tasks: list.filter((t) => t.plan_date == null) },
  ]

  const approveAll = () => list.forEach((t) => update.mutate({ id: t.id, patch: { status: 'approved' } }))

  return (
    <Layout active="approval">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-10">
        <header className="mb-6 flex flex-wrap items-end gap-4">
          <div className="mr-auto">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Onay bekleyenler</h1>
            <p className="mt-1 text-sm text-slate-500">
              Taslak görevleri gözden geçirin; onayladıklarınız takibe alınır.
            </p>
          </div>
          {list.length > 1 && (
            <button
              onClick={approveAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
            >
              <CheckCheck className="size-4" />
              Tümünü onayla ({list.length})
            </button>
          )}
        </header>

        <div className="space-y-6">
          <QuickAdd />

          {isPending ? (
            <p className="py-8 text-center text-sm text-slate-400">Yükleniyor…</p>
          ) : list.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center">
              <Inbox className="mx-auto size-9 text-slate-300" />
              <h2 className="mt-3 font-medium text-slate-700">Onay bekleyen görev yok</h2>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                Yeni eklenen görevler burada toplanır. Hepsi onaylanmış görünüyor.
              </p>
            </section>
          ) : (
            groups.map((g) => (
              <TaskSection
                key={g.title}
                title={g.title}
                tasks={g.tasks}
                context="approval"
                expanded={expanded}
                onToggle={toggle}
              />
            ))
          )}
        </div>
      </div>
    </Layout>
  )
}
