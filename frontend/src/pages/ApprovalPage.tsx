import { useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import QuickAdd from '../components/QuickAdd'
import { SelectionProvider } from '../components/Selection'
import { TaskCursorProvider } from '../components/TaskCursor'
import TaskSection from '../components/TaskSection'
import { Button, buttonClass, EmptyState, Page, PageHeader, Spinner } from '../components/ui'
import { useDraftTasks, useUpdateWithUndo } from '../lib/hooks'
import { todayKey } from '../lib/dates'

/** Every draft task, across days and projects, waiting to be approved. */
export default function ApprovalPage() {
  const { data: drafts, isPending } = useDraftTasks()
  const updateWithUndo = useUpdateWithUndo()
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

  const approveAll = () => updateWithUndo(list, { status: 'approved' }, `${list.length} görev onaylandı`)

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
            <EmptyState
              icon={CheckCheck}
              tone="success"
              title="Her şey onaylı"
              action={
                <Link to={`/gun/${today}`} className={buttonClass('secondary', 'md')}>
                  Bugünün planına git
                </Link>
              }
            >
              Yeni eklenen görevler taslak olarak burada toplanır; şu an bekleyen yok.
            </EmptyState>
          ) : (
            <SelectionProvider ids={groups.flatMap((g) => g.tasks.map((t) => t.id))}>
              <TaskCursorProvider>
                {groups.map((g) => (
                  <TaskSection
                    key={g.title}
                    title={g.title}
                    tasks={g.tasks}
                    context="approval"
                    expanded={expanded}
                    onToggle={toggle}
                    selectToggle={g === groups.find((x) => x.tasks.length > 0)}
                  />
                ))}
              </TaskCursorProvider>
            </SelectionProvider>
          )}
        </div>
      </Page>
    </Layout>
  )
}
