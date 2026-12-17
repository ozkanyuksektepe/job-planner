import { useState } from 'react'
import { CheckCheck, Inbox } from 'lucide-react'
import Layout from '../components/Layout'
import QuickAdd from '../components/QuickAdd'
import TaskSection from '../components/TaskSection'
import { Button, EmptyState, Page, PageHeader, Spinner } from '../components/ui'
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
      <Page>
        <PageHeader
          title="Onay bekleyenler"
          description="Taslak görevleri gözden geçirin; onayladıklarınız takibe alınır."
          actions={
            list.length > 1 && (
              <Button variant="primary" icon={CheckCheck} onClick={approveAll}>
                Tümünü onayla ({list.length})
              </Button>
            )
          }
        />

        <div className="space-y-8">
          <QuickAdd />

          {isPending ? (
            <Spinner />
          ) : list.length === 0 ? (
            <EmptyState icon={Inbox} title="Onay bekleyen görev yok">
              Yeni eklenen görevler burada toplanır. Şu an her şey onaylanmış görünüyor.
            </EmptyState>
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
      </Page>
    </Layout>
  )
}
