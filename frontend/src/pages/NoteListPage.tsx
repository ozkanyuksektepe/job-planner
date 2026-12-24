import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { FolderInput, FolderPlus, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react'
import Layout from '../components/Layout'
import MemoCard from '../components/MemoCard'
import { ConfirmModal } from '../components/Modal'
import NoteComposer from '../components/NoteComposer'
import NotePlanner from '../components/NotePlanner'
import NoteSortSelect from '../components/NoteSortSelect'
import TopicDialog from '../components/TopicDialog'
import TopicSquares from '../components/TopicSquares'
import { Button, cn, EmptyState, IconButton, Page, PageHeader, SectionLabel, Spinner } from '../components/ui'
import type { DayNote, Topic } from '../lib/api'
import { renderMarkdown } from '../lib/markdown'
import { useDeleteTopic, useSaveMemo } from '../lib/hooks'
import { sortNotes, sortTopics, topicHref, useNoteEntries, useNoteSort } from '../lib/notes'
import { toast } from '../lib/toast'
import { formatLongDate, formatWeekday, parseKey, relativeDayLabel } from '../lib/dates'

/**
 * Notes in full, one under the other. ?proje=ID shows a project: its topics as squares, then the
 * notes under no topic; with &baslik=ID the notes of that topic. ?not=ID or ?gun=DATE (a note
 * opened from its square or from search) brings that note into view.
 */
export default function NoteListPage() {
  const [params] = useSearchParams()
  // Remounted per project and topic, so an open note box starts in the right place.
  return <NoteList key={`${params.get('proje')}-${params.get('baslik')}`} />
}

function NoteList() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const topicId = params.has('baslik') ? Number(params.get('baslik')) : null
  const projectId = params.has('proje') ? Number(params.get('proje')) : null
  const target = params.has('not') ? `not-${params.get('not')}` : params.has('gun') ? `gun-${params.get('gun')}` : null

  const { entries, projects, topics } = useNoteEntries()
  const [saved, setSort] = useNoteSort()
  const sort = projectId !== null && saved === 'project' ? 'new' : saved
  const [adding, setAdding] = useState(false)
  const [topicDialog, setTopicDialog] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [gathering, setGathering] = useState(false)
  const save = useSaveMemo()
  const delTopic = useDeleteTopic()

  const project = projects.find((p) => p.id === projectId)
  const topic = topics.find((t) => t.id === topicId && t.project_id === projectId)
  const projectTopics = project && !topic ? topics.filter((t) => t.project_id === project.id) : []
  const list =
    entries &&
    sortNotes(
      projectId === null
        ? entries
        : entries.filter((e) => e.memo?.project_id === projectId && e.memo.topic_id === (topic?.id ?? null)),
      sort,
      projects,
    )

  /** Puts all of the project's notes without a topic under the new one. */
  const gather = async (t: Topic) => {
    const memos = list?.flatMap((e) => e.memo ?? []) ?? []
    try {
      for (const m of memos) {
        await save.mutateAsync({ id: m.id, project_id: m.project_id, topic_id: t.id, body: m.body })
      }
      toast({ message: `${memos.length} not “${t.name}” başlığına alındı` })
    } catch {
      // the failed change shows its own toast; the notes moved so far stay moved
    }
    navigate(topicHref(t))
  }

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
            <span className="flex items-center gap-1.5">
              <Link to="/notlar" className="hover:text-zinc-900">
                ← Notlar
              </Link>
              {topic && project && (
                <>
                  <span className="text-zinc-300">/</span>
                  <Link to={`/notlar/liste?proje=${project.id}`} className="hover:text-zinc-900">
                    {project.name}
                  </Link>
                </>
              )}
            </span>
          }
          title={
            project ? (
              <span className="flex items-center gap-3">
                <span className="size-3.5 shrink-0 rounded" style={{ backgroundColor: project.color }} aria-hidden />
                <span className="min-w-0 break-words">{topic?.name ?? project.name}</span>
              </span>
            ) : (
              'Tüm notlar'
            )
          }
          actions={
            <>
              <NoteSortSelect value={sort} onChange={setSort} byProject={projectId === null} />
              {topic && (
                <>
                  <IconButton icon={Pencil} label="Başlığı yeniden adlandır" onClick={() => setTopicDialog(true)} />
                  <IconButton
                    icon={Trash2}
                    label="Başlığı sil"
                    onClick={() => setConfirmDelete(true)}
                    className="hover:bg-rose-50 hover:text-rose-600"
                  />
                </>
              )}
              {project && !topic && (
                <Button icon={FolderPlus} onClick={() => setTopicDialog(true)}>
                  Başlık ekle
                </Button>
              )}
              {!adding && addButton}
            </>
          }
        />

        {adding && (
          <div className="mb-6">
            <NoteComposer projectId={project?.id} topicId={topic?.id} onClose={() => setAdding(false)} />
          </div>
        )}

        {entries && projectTopics.length > 0 && (
          <section className="mb-8">
            <SectionLabel className="mb-3">Başlıklar</SectionLabel>
            <TopicSquares topics={sortTopics(projectTopics, entries, sort, projects)} projects={projects} />
          </section>
        )}
        {project && !topic && !!list?.length && (
          <div className="mb-3 flex items-center gap-3">
            <SectionLabel className="mr-auto">Başlıksız notlar</SectionLabel>
            {list.length > 1 && (
              <Button variant="ghost" size="sm" icon={FolderInput} onClick={() => setGathering(true)}>
                Hepsini bir başlığa al
              </Button>
            )}
          </div>
        )}

        {!list ? (
          <Spinner />
        ) : list.length === 0 ? (
          !adding &&
          projectTopics.length === 0 && (
            <EmptyState icon={NotebookPen} title="Henüz not yok" action={addButton}>
              {topic
                ? 'Bu başlığın altına istediğiniz kadar not ekleyebilirsiniz.'
                : project
                  ? 'Not ekleyin ya da notları toplamak için bir başlık açın.'
                  : 'Eklediğiniz notlar burada listelenir.'}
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

      {project && (
        <TopicDialog
          open={topicDialog}
          onClose={() => setTopicDialog(false)}
          projectId={project.id}
          topic={topic}
          onSaved={(t) => !topic && navigate(topicHref(t))}
        />
      )}
      {project && !topic && (
        <TopicDialog
          open={gathering}
          onClose={() => setGathering(false)}
          projectId={project.id}
          description={`Bu projedeki başlıksız ${list?.length ?? 0} not yeni başlığın altına alınır.`}
          onSaved={gather}
        />
      )}
      {topic && (
        <ConfirmModal
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() =>
            delTopic.mutate(topic.id, {
              onSuccess: () => {
                toast({ message: `“${topic.name}” başlığı silindi` })
                navigate(`/notlar/liste?proje=${topic.project_id}`, { replace: true })
              },
            })
          }
          title="Başlık silinsin mi?"
          message={
            <>
              <b className="font-semibold text-zinc-900">{topic.name}</b> silinecek. İçindeki notlar{' '}
              <b className="font-semibold text-zinc-900">silinmez</b>; projede başlıksız olarak kalır.
            </>
          }
          confirmLabel="Başlığı sil"
        />
      )}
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

/** A day's note; it is edited on the day's page, which a click anywhere on the card opens. */
function DayCard({ note }: { note: DayNote }) {
  const navigate = useNavigate()
  const href = `/gun/${note.date}#gunun-notu`
  return (
    // Not one big link: text inside a link cannot be selected by dragging over it.
    <div
      onClick={(e) => {
        if (window.getSelection()?.toString()) return // selecting text to plan or copy
        if ((e.target as Element).closest('a, button')) return
        navigate(href)
      }}
      className="cursor-pointer rounded-xl border border-zinc-200/80 bg-white px-5 py-4 shadow-card transition hover:border-zinc-300 hover:shadow-pop"
    >
      <div className="mb-2 flex min-h-7 flex-wrap items-center gap-2 text-[13px]">
        <DayHeading date={note.date} />
        <Link to={href} className="ml-auto text-[11px] font-medium text-zinc-400 hover:text-zinc-900">
          Günün notu
        </Link>
      </div>
      <NotePlanner>
        {(itemAction) => (
          <div
            className={cn(
              'md max-h-40 overflow-hidden text-zinc-600',
              // long notes fade out at the cut instead of ending mid-line
              (note.body.length > 360 || note.body.split('\n').length > 6) &&
                '[mask-image:linear-gradient(to_bottom,black_70%,transparent)]',
            )}
          >
            {renderMarkdown(note.body, { plainLinks: true, itemAction })}
          </div>
        )}
      </NotePlanner>
    </div>
  )
}
