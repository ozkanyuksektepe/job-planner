import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { NotebookPen, Plus } from 'lucide-react'
import Layout from '../components/Layout'
import MemoCard from '../components/MemoCard'
import NoteComposer, { hasDraft } from '../components/NoteComposer'
import { Button, cn, EmptyState, Page, PageHeader, Spinner } from '../components/ui'
import type { DayNote, Memo } from '../lib/api'
import { useMemos, useNotes } from '../lib/hooks'
import { renderMarkdown } from '../lib/markdown'
import { formatLongDate, formatWeekday, parseKey, relativeDayLabel } from '../lib/dates'

type Entry = { date: string; memo: Memo } | { date: string; memo?: undefined; day: DayNote }

/** All notes, newest day first: the ones added here and the day pages' "note of the day". */
export default function NotesPage() {
  const { data: notes } = useNotes()
  const { data: memos } = useMemos()
  const [adding, setAdding] = useState(hasDraft)

  // Within a day the added notes (newest first) come before the day's note.
  const entries: Entry[] | undefined =
    notes &&
    memos &&
    [...memos.map((memo) => ({ date: memo.date, memo })), ...notes.map((day) => ({ date: day.date, day }))].sort(
      (a, b) => b.date.localeCompare(a.date),
    )

  // Opened as /notlar?not=ID (from search): bring that note into view.
  const [params] = useSearchParams()
  const target = params.get('not')
  const loaded = !!entries
  useEffect(() => {
    if (loaded && target) document.getElementById(`not-${target}`)?.scrollIntoView({ block: 'center' })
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
          title="Notlar"
          description="Buradan eklediğiniz notlar ve günlere yazdığınız notlar."
          actions={!adding && addButton}
        />

        {adding && (
          <div className="mb-6">
            <NoteComposer onClose={() => setAdding(false)} />
          </div>
        )}

        {!entries ? (
          <Spinner />
        ) : entries.length === 0 ? (
          !adding && (
            <EmptyState icon={NotebookPen} title="Henüz not yok" action={addButton}>
              Buradan ya da bir günün sayfasındaki “Günün notu” alanından yazdıklarınız burada, yeniden eskiye
              listelenir.
            </EmptyState>
          )
        ) : (
          <ol className="relative space-y-3 before:absolute before:top-3 before:bottom-3 before:left-[7px] before:w-px before:bg-zinc-200">
            {entries.map((e) => (
              <li
                key={e.memo ? e.memo.id : e.date}
                id={e.memo ? `not-${e.memo.id}` : undefined}
                className="relative pl-8"
              >
                <span className="absolute top-5 left-[3px] size-[9px] rounded-full border-2 border-white bg-zinc-300 ring-1 ring-zinc-200" />
                {e.memo ? <MemoCard memo={e.memo} header={<DayHeading date={e.date} />} /> : <DayCard note={e.day} />}
              </li>
            ))}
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
