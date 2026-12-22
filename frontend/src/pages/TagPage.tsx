import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Tag } from 'lucide-react'
import Layout from '../components/Layout'
import QuickAdd from '../components/QuickAdd'
import { SelectionProvider } from '../components/Selection'
import { TaskCursorProvider } from '../components/TaskCursor'
import TaskSection from '../components/TaskSection'
import { EmptyState, Page, PageHeader, Spinner, buttonClass } from '../components/ui'
import { useTagTasks } from '../lib/hooks'
import { isClosed } from '../lib/tasks'

/** The tasks carrying one tag: open ones by day, then the closed ones. */
export default function TagPage() {
  const tag = useParams().tag ?? ''
  // Remounted per tag so the open row and selection start fresh.
  return <TagTasks key={tag} tag={tag} />
}

function TagTasks({ tag }: { tag: string }) {
  const { data: tasks, isPending } = useTagTasks(tag)
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))

  const open = tasks?.filter((t) => !isClosed(t.status)) ?? []
  const closed = tasks?.filter((t) => isClosed(t.status)) ?? []

  return (
    <Layout active="tags">
      <Page>
        <PageHeader
          title={`@${tag}`}
          description={tasks ? `${open.length} açık · ${tasks.length} görev` : undefined}
          actions={
            <Link to="/etiketler" className={buttonClass('ghost', 'sm')}>
              <ArrowLeft className="size-3.5" />
              Tüm etiketler
            </Link>
          }
        />

        <div className="space-y-8">
          <QuickAdd tags={[tag]} />

          {isPending ? (
            <Spinner />
          ) : open.length === 0 && closed.length === 0 ? (
            <EmptyState icon={Tag} title="Bu etikette görev yok">
              Yukarıya yazdığınız görevler @{tag} etiketiyle eklenir.
            </EmptyState>
          ) : (
            <SelectionProvider ids={[...open, ...closed].map((t) => t.id)}>
              <TaskCursorProvider>
                <TaskSection
                  title="Açık"
                  tasks={open}
                  context="search"
                  expanded={expanded}
                  onToggle={toggle}
                  selectToggle
                />
                <div className="mt-8">
                  <TaskSection
                    title="Kapananlar"
                    tasks={closed}
                    context="search"
                    expanded={expanded}
                    onToggle={toggle}
                    collapsible
                    defaultOpen={false}
                    selectToggle={open.length === 0}
                  />
                </div>
              </TaskCursorProvider>
            </SelectionProvider>
          )}
        </div>
      </Page>
    </Layout>
  )
}
