import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { NotebookPen, Plus } from 'lucide-react'
import Layout from '../components/Layout'
import MemoCard from '../components/MemoCard'
import NoteComposer from '../components/NoteComposer'
import NoteSortSelect from '../components/NoteSortSelect'
import { Button, cn, EmptyState, Page, PageHeader, Spinner } from '../components/ui'
import type { DayNote } from '../lib/api'
import { renderMarkdown } from '../lib/markdown'
import { sortNotes, useNoteEntries, useNoteSort } from '../lib/notes'
import { formatLongDate, formatWeekday, parseKey, relativeDayLabel } from '../lib/dates'

/**
 * Notes in full, one under the other. ?proje=ID shows one project's notes; ?not=ID or ?gun=DATE
 * (a note opened from its square or from search) brings that note into view.
 */
export default function NoteListPage() {
  const [params] = useSearchParams()
  const projectId = params.has('proje') ? Number(params.get('proje')) : null
  const target = params.has('not') ? `not-${params.get('not')}` : params.has('gun') ? `gun-${params.get('gun')}` : null

  const { entries, projects } = useNoteEntries()
  const [saved, setSort] = useNoteSort()
  const sort = projectId !== null && saved === 'project' ? 'new' : saved
  const [adding, setAdding] = useState(false)

  const project = projects.find((p) => p.id === projectId)
  const list =
    entries &&
    sortNotes(
      projectId === null ? entries : entries.filter((e) => e.memo?.project_id === projectId),
      sort,
      projects,
    )

  const loaded = !!list
  useEffect(() => {
    if (loaded && target) document.getElementById(target)?.scrollIntoView({ block: 'center' })
  }, [loaded, target])

  const addButton = (
    <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
      Not ekle
    </Button>
  )

  return (
    <Layout active="notes">
      <Page>
        <PageHeader
          eyebrow={
            <Link to="/notlar" className="hover:text-zinc-900">
              ← Notlar
            </Link>
          }
          title={
            project ? (
              <span className="flex items-center gap-3">
                <span className="size-3.5 shrink-0 rounded" style={{ backgroundColor: project.color }} aria-hidden />
                <span className="min-w-0 break-words">{project.name}</span>
              </span>
            ) : (
              'Tüm notlar'
            )
          }
          actions={
            <>
              <NoteSortSelect value={sort} onChange={setSort} byProject={projectId === null} />
              {!adding && addButton}
            </>
          }
        />

        {adding && (
          <div className="mb-6">
            <NoteComposer projectId={projectId} onClose={() => setAdding(false)} />
          </div>
        )}

        {!list ? (
          <Spinner />
        ) : list.length === 0 ? (
          !adding && (
            <EmptyState icon={NotebookPen} title="Henüz not yok" action={addButton}>
              {project ? 'Bu projeye ait not yok.' : 'Eklediğiniz notlar burada listelenir.'}
            </EmptyState>
          )
        ) : (
          <ol className="relative space-y-3 before:absolute before:top-3 before:bottom-3 before:left-[7px] before:w-px before:bg-zinc-200">
            {list.map((e) => {
              const id = e.memo ? `not-${e.memo.id}` : `gun-${e.date}`
              return (
                <li key={id} id={id} className="relative pl-8">
                  <span className="absolute top-5 left-[3px] size-[9px] rounded-full border-2 border-white bg-zinc-300 ring-1 ring-zinc-200" />
                  {e.memo ? <MemoCard memo={e.memo} header={<DayHeading date={e.date} />} /> : <DayCard note={e.day} />}
                </li>
              )
            })}
          </ol>
        )}
      </Page>
    </Layout>
  )
}

function DayHeading({ date }: { date: string }) {
  const d = parseKey(date)!
  const rel = relativeDayLabel(d)
  return (
    <span className="flex items-baseline gap-2">
      <span className="font-semibold text-zinc-900">{formatLongDate(d)}</span>
      <span className="text-zinc-400 capitalize">{formatWeekday(d)}</span>
      {rel && <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-600">{rel}</span>}
    </span>
  )
}

/** A day's note; it is edited on the day's page. */
function DayCard({ note }: { note: DayNote }) {
  return (
    <Link
      to={`/gun/${note.date}#gunun-notu`}
      className="block rounded-xl border border-zinc-200/80 bg-white px-5 py-4 shadow-card transition hover:border-zinc-300 hover:shadow-pop"
    >
      <div className="mb-2 flex min-h-7 flex-wrap items-center gap-2 text-[13px]">
        <DayHeading date={note.date} />
        <span className="ml-auto text-[11px] font-medium text-zinc-400">Günün notu</span>
      </div>
      <div
        className={cn(
          'md max-h-40 overflow-hidden text-zinc-600',
          // long notes fade out at the cut instead of ending mid-line
          (note.body.length > 360 || note.body.split('\n').length > 6) &&
            '[mask-image:linear-gradient(to_bottom,black_70%,transparent)]',
        )}
      >
        {renderMarkdown(note.body, { plainLinks: true })}
      </div>
    </Link>
  )
}
