import { Link } from 'react-router-dom'
import { NotebookPen } from 'lucide-react'
import Layout from '../components/Layout'
import { buttonClass, cn, EmptyState, Page, PageHeader, Spinner } from '../components/ui'
import { useNotes } from '../lib/hooks'
import { renderMarkdown } from '../lib/markdown'
import { formatLongDate, formatWeekday, parseKey, relativeDayLabel, todayKey } from '../lib/dates'

/** All day notes, newest day first. */
export default function NotesPage() {
  const { data: notes, isPending } = useNotes()

  return (
    <Layout active="notes">
      <Page>
        <PageHeader title="Notlar" description="Günlere yazdığınız notlar. Bir nota tıklayınca o günü açar." />

        {isPending ? (
          <Spinner />
        ) : notes?.length === 0 ? (
          <EmptyState
            icon={NotebookPen}
            title="Henüz not yok"
            action={
              <Link to={`/gun/${todayKey()}#gunun-notu`} className={buttonClass('primary', 'md')}>
                Bugünün notunu yaz
              </Link>
            }
          >
            Günlerin sayfasındaki “Günün notu” alanına yazdıklarınız burada, yeniden eskiye listelenir.
          </EmptyState>
        ) : (
          <ol className="relative space-y-3 before:absolute before:top-3 before:bottom-3 before:left-[7px] before:w-px before:bg-zinc-200">
            {notes?.map((n) => {
              const d = parseKey(n.date)!
              const rel = relativeDayLabel(d)
              return (
                <li key={n.date} className="relative pl-8">
                  <span className="absolute top-5 left-[3px] size-[9px] rounded-full border-2 border-white bg-zinc-300 ring-1 ring-zinc-200" />
                  <Link
                    to={`/gun/${n.date}`}
                    className="block rounded-xl border border-zinc-200/80 bg-white px-5 py-4 shadow-card transition hover:border-zinc-300 hover:shadow-pop"
                  >
                    <div className="mb-2 flex items-baseline gap-2 text-[13px]">
                      <span className="font-semibold text-zinc-900">{formatLongDate(d)}</span>
                      <span className="text-zinc-400 capitalize">{formatWeekday(d)}</span>
                      {rel && (
                        <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-600">
                          {rel}
                        </span>
                      )}
                    </div>
                    <div
                      className={cn(
                        'md max-h-40 overflow-hidden text-zinc-600',
                        // long notes fade out at the cut instead of ending mid-line
                        (n.body.length > 360 || n.body.split('\n').length > 6) &&
                          '[mask-image:linear-gradient(to_bottom,black_70%,transparent)]',
                      )}
                    >
                      {renderMarkdown(n.body, { plainLinks: true })}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </Page>
    </Layout>
  )
}
