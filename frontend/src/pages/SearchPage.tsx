import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { NotebookPen, Search } from 'lucide-react'
import Layout from '../components/Layout'
import Highlight from '../components/Highlight'
import TaskSection from '../components/TaskSection'
import { useSearch } from '../lib/hooks'
import { searchTerms, snippet } from '../lib/search'
import { formatLongDate, parseKey } from '../lib/dates'

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [input, setInput] = useState(q)
  const [expanded, setExpanded] = useState<number | null>(null)

  // Keep the URL (and so the query) in step with the box, without a history entry per key.
  useEffect(() => {
    const t = setTimeout(() => {
      if (input.trim() !== q.trim()) setParams(input.trim() ? { q: input } : {}, { replace: true })
    }, 200)
    return () => clearTimeout(t)
  }, [input, q, setParams])

  const { data, isFetching } = useSearch(q)
  const terms = searchTerms(q)
  const count = data ? data.tasks.length + data.projects.length + data.notes.length : 0

  return (
    <Layout active="search">
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-10">
        <h1 className="sr-only">Ara</h1>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100">
          <Search className="size-5 text-slate-400" />
          <input
            id="search-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoFocus
            autoComplete="off"
            placeholder="Görev, proje veya not ara…"
            className="min-w-0 flex-1 bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-400"
          />
          {isFetching && <span className="text-xs text-slate-400">Aranıyor…</span>}
        </div>
        <p className="mt-2 text-xs text-slate-400">
          Büyük/küçük harf ve Türkçe karakter fark etmez: “musteri” yazınca “Müşteri” de bulunur.
        </p>

        <div className="mt-8 space-y-8">
          {!q.trim() ? null : data && count === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">“{q}” için sonuç bulunamadı.</p>
          ) : (
            data && (
              <>
                {data.projects.length > 0 && (
                  <section>
                    <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Projeler <span className="font-normal">({data.projects.length})</span>
                    </h2>
                    <ul className="space-y-2">
                      {data.projects.map((p) => (
                        <li key={p.id}>
                          <Link
                            to={`/projeler/${p.id}`}
                            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-indigo-200 hover:shadow"
                          >
                            <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium text-slate-800">
                                <Highlight text={p.name} terms={terms} />
                              </span>
                              {p.description && (
                                <span className="block truncate text-xs text-slate-500">
                                  <Highlight text={snippet(p.description, terms)} terms={terms} />
                                </span>
                              )}
                            </span>
                            {p.archived && <span className="text-xs text-slate-400">Arşivde</span>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <TaskSection
                  title="Görevler"
                  tasks={data.tasks}
                  context="search"
                  expanded={expanded}
                  onToggle={(id) => setExpanded((cur) => (cur === id ? null : id))}
                  highlight={terms}
                />

                {data.notes.length > 0 && (
                  <section>
                    <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Notlar <span className="font-normal">({data.notes.length})</span>
                    </h2>
                    <ul className="space-y-2">
                      {data.notes.map((n) => (
                        <li key={n.date}>
                          <Link
                            to={`/gun/${n.date}`}
                            className="block rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:border-indigo-200 hover:shadow"
                          >
                            <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                              <NotebookPen className="size-3.5" />
                              {formatLongDate(parseKey(n.date)!)}
                            </span>
                            <span className="block whitespace-pre-line text-sm text-slate-700">
                              <Highlight text={snippet(n.body, terms)} terms={terms} />
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )
          )}
        </div>
      </div>
    </Layout>
  )
}
