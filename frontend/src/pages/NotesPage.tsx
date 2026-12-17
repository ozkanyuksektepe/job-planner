import { Link } from 'react-router-dom'
import { NotebookPen } from 'lucide-react'
import Layout from '../components/Layout'
import { useNotes } from '../lib/hooks'
import { formatLongDate, formatWeekday, parseKey, relativeDayLabel } from '../lib/dates'

/** All day notes, newest day first. */
export default function NotesPage() {
  const { data: notes, isPending } = useNotes()

  return (
    <Layout active="notes">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-10">
        <header className="mb-6">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Notlar</h1>
          <p className="mt-1 text-sm text-slate-500">Günlere yazdığınız notlar. Bir nota tıklayınca o günü açar.</p>
        </header>

        {isPending ? (
          <p className="py-8 text-center text-sm text-slate-400">Yükleniyor…</p>
        ) : notes?.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center">
            <NotebookPen className="mx-auto size-9 text-slate-300" />
            <h2 className="mt-3 font-medium text-slate-700">Henüz not yok</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              Herhangi bir günün sayfasındaki “Günün notu” alanına yazdıklarınız burada listelenir.
            </p>
          </section>
        ) : (
          <ul className="space-y-3">
            {notes?.map((n) => {
              const d = parseKey(n.date)!
              const rel = relativeDayLabel(d)
              return (
                <li key={n.date}>
                  <Link
                    to={`/gun/${n.date}`}
                    className="block rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition hover:border-indigo-200 hover:shadow"
                  >
                    <div className="mb-1.5 flex items-center gap-2 text-sm">
                      <span className="font-semibold text-slate-800">{formatLongDate(d)}</span>
                      <span className="capitalize text-slate-400">{formatWeekday(d)}</span>
                      {rel && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          {rel}
                        </span>
                      )}
                    </div>
                    <p className="line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-slate-600">{n.body}</p>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Layout>
  )
}
