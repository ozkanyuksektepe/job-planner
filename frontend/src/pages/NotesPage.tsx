import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, NotebookPen, Plus } from 'lucide-react'
import Layout from '../components/Layout'
import NoteComposer, { hasDraft } from '../components/NoteComposer'
import NoteSortSelect from '../components/NoteSortSelect'
import { Button, EmptyState, Page, PageHeader, SectionLabel, Spinner } from '../components/ui'
import type { Project } from '../lib/api'
import { plainText } from '../lib/markdown'
import { sortNotes, useNoteEntries, useNoteSort, type NoteEntry } from '../lib/notes'
import { formatLongDate, parseKey } from '../lib/dates'

const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3'

/** Overview: a square per project, then a small square per note. Both open the note list. */
export default function NotesPage() {
  const { entries, projects } = useNoteEntries()
  const [sort, setSort] = useNoteSort()
  const [adding, setAdding] = useState(hasDraft)

  const count = (p: Project) => entries?.filter((e) => e.memo?.project_id === p.id).length ?? 0
  // Archived projects stay only while they hold notes.
  const squares = projects.filter((p) => !p.archived || count(p) > 0)

  const addButton = (
    <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>
      Not ekle
    </Button>
  )

  return (
    <Layout active="notes">
      <Page wide>
        <PageHeader title="Notlar" actions={!adding && addButton} />

        {adding && (
          <div className="mb-8">
            <NoteComposer onClose={() => setAdding(false)} />
          </div>
        )}

        {!entries ? (
          <Spinner />
        ) : (
          <div className="space-y-8">
            {squares.length > 0 && (
              <section>
                <SectionLabel className="mb-3">Projeler</SectionLabel>
                <ul className={GRID}>
                  {squares.map((p) => (
                    <li key={p.id}>
                      <Link
                        to={`/notlar/liste?proje=${p.id}`}
                        className="flex aspect-square flex-col justify-between rounded-xl p-4 text-on-color shadow-card transition hover:-translate-y-0.5 hover:shadow-pop"
                        style={{ backgroundColor: p.color }}
                      >
                        <span className="line-clamp-3 text-base font-semibold break-words">{p.name}</span>
                        <span className="text-xs font-medium opacity-80">{count(p)} not</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {entries.length > 0 ? (
              <section>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <SectionLabel className="mr-auto">Notlar</SectionLabel>
                  <Link
                    to="/notlar/liste"
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-zinc-500 hover:text-zinc-900"
                  >
                    Tümünü oku <ChevronRight className="size-3.5" />
                  </Link>
                  <NoteSortSelect value={sort} onChange={setSort} />
                </div>
                <ul className={GRID}>
                  {sortNotes(entries, sort, projects).map((e) => (
                    <li key={e.memo ? e.memo.id : e.date}>
                      <NoteSquare entry={e} project={projects.find((p) => p.id === e.memo?.project_id)} />
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              !adding && (
                <EmptyState icon={NotebookPen} title="Henüz not yok" action={addButton}>
                  Buradan ya da bir günün sayfasındaki “Günün notu” alanından yazdıklarınız burada görünür.
                </EmptyState>
              )
            )}
          </div>
        )}
      </Page>
    </Layout>
  )
}

function NoteSquare({ entry, project }: { entry: NoteEntry; project?: Project }) {
  const body = entry.memo ? entry.memo.body : entry.day.body
  const [first, ...rest] = body.trim().split('\n')
  const excerpt = plainText(rest.join('\n'))

  return (
    <Link
      to={entry.memo ? `/notlar/liste?not=${entry.memo.id}` : `/notlar/liste?gun=${entry.date}`}
      className="flex aspect-square flex-col gap-1.5 overflow-hidden rounded-xl border border-zinc-200/80 bg-white p-3.5 shadow-card transition hover:border-zinc-300 hover:shadow-pop"
      style={project && { borderTop: `3px solid ${project.color}` }}
    >
      <span className="line-clamp-2 shrink-0 text-[13px] font-semibold break-words text-zinc-900">
        {plainText(first) || 'Not'}
      </span>
      <span className="min-h-0 flex-1 overflow-hidden text-xs leading-relaxed break-words text-zinc-500 [mask-image:linear-gradient(to_bottom,black_60%,transparent)]">
        {excerpt}
      </span>
      <span className="shrink-0 truncate text-[11px] text-zinc-400">
        {formatLongDate(parseKey(entry.date)!)}
        {project ? ` · ${project.name}` : entry.day ? ' · Günün notu' : ''}
      </span>
    </Link>
  )
}
