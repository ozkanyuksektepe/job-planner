import { useState } from 'react'
import { CalendarOff } from 'lucide-react'
import Layout from '../components/Layout'
import QuickAdd from '../components/QuickAdd'
import { SelectionProvider } from '../components/Selection'
import { OpenTaskFromUrl, TaskCursorProvider } from '../components/TaskCursor'
import TaskSection from '../components/TaskSection'
import { EmptyState, Page, PageHeader, Spinner } from '../components/ui'
import { useUndatedTasks } from '../lib/hooks'
import { isClosed } from '../lib/tasks'

/** Tasks without a day ("Sonra"): ideas and work not planned yet. */
export default function LaterPage() {
  const { data: tasks, isPending } = useUndatedTasks()
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))

  const open = tasks?.filter((t) => !isClosed(t.status)) ?? []
  const closed = tasks?.filter((t) => isClosed(t.status)) ?? []

  return (
    <Layout active="later">
      <Page>
        <PageHeader
          title="Sonra"
          description="Henüz bir güne bağlanmamış görevler. Hazır olduğunda bir güne planlayın ya da takvimdeki Sonra panelinden sürükleyin."
        />

        <div className="space-y-8">
          <QuickAdd undated />

          {isPending ? (
            <Spinner />
          ) : open.length === 0 && closed.length === 0 ? (
            <EmptyState icon={CalendarOff} title="Sonra listesi boş">
              Tarih vermeden eklediğiniz görevler burada toplanır. Yukarıya yazın ya da bir görevi düzenleyicideki
              “Sonraya bırak” ile buraya gönderin.
            </EmptyState>
          ) : (
            <SelectionProvider ids={[...open, ...closed].map((t) => t.id)}>
              <TaskCursorProvider>
              <OpenTaskFromUrl open={setExpanded} />
              <TaskSection
                title="Açık"
                tasks={open}
                context="later"
                expanded={expanded}
                onToggle={toggle}
                selectToggle
              />
              <div className="mt-8">
                <TaskSection
                  title="Kapananlar"
                  tasks={closed}
                  context="later"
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
