import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, NotebookPen, Plus, Search, SearchX } from 'lucide-react'
import Layout from '../components/Layout'
import Highlight from '../components/Highlight'
import TaskSection from '../components/TaskSection'
import { Button, EmptyState, Kbd, Page } from '../components/ui'
import { useCreateTask, useSearch } from '../lib/hooks'
import { toast } from '../lib/toast'
import { searchTerms, snippet } from '../lib/search'
import { formatLongDate, parseKey, todayKey } from '../lib/dates'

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
  const count = data ? data.tasks.length + data.projects.length + data.notes.length + data.memos.length : 0

  // Nothing found: offer to add what was searched as a task for today.
  const create = useCreateTask()
  const resetCreate = create.reset
  useEffect(() => resetCreate(), [q, resetCreate])
  const addAsTask = () =>
    create.mutate(
      { title: q.trim(), plan_date: todayKey() },
      {
        onSuccess: () => toast({ message: 'Görev bugüne eklendi' }),
        onError: (e) => toast({ message: `Görev eklenemedi: ${e.message}` }),
      },
    )

  return (
    <Layout active="search">
      <Page>
        <h1 className="sr-only">Ara</h1>
        <div className="flex items-center gap-3 rounded-xl border border-zinc-200/80 bg-white px-4 shadow-card transition focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-900/5">
          <Search className="size-[18px] text-zinc-400" />
          <input
            id="search-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoFocus
            autoComplete="off"
            aria-label="Ara"
            placeholder="Görev, proje veya not ara…"
            className="h-12 min-w-0 flex-1 bg-transparent text-[15px] text-zinc-900 outline-none placeholder:text-zinc-400"
          />
          {isFetching ? (
            <span className="size-4 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-500" />
          ) : (
            <Kbd>⌘K</Kbd>
          )}
        </div>
        <p className="mt-2.5 px-1 text-xs text-zinc-400">
          Büyük/küçük harf ve Türkçe karakter fark etmez: “musteri” yazınca “Müşteri” de bulunur.
        </p>

        <div className="mt-10 space-y-8">
          {!q.trim() ? (
            <EmptyState icon={Search} title="Ne arıyorsunuz?">
              Görevler (açıklama ve alt adımlarıyla), projeler ve günlerin notları aranır. Her yerden <Kbd>⌘K</Kbd> ile ya
              da yazı alanı dışındayken <Kbd>/</Kbd> ile açılır.
            </EmptyState>
          ) : data && count === 0 ? (
            <EmptyState
              icon={SearchX}
              title="Sonuç bulunamadı"
              action={
                <Button icon={Plus} onClick={addAsTask} disabled={create.isPending || create.isSuccess}>
                  {create.isSuccess ? 'Eklendi' : `“${q.trim()}” görevini bugüne ekle`}
                </Button>
              }
            >
              “{q}” için görev, proje veya not yok. Farklı bir kelime deneyin ya da bunu yeni görev olarak ekleyin.
            </EmptyState>
          ) : (
            data && (
              <>
                {data.projects.length > 0 && (
                  <ResultGroup title="Projeler" count={data.projects.length}>
                    {data.projects.map((p) => (
                      <ResultLink key={p.id} to={`/projeler/${p.id}`}>
                        <span
                          className="flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold text-on-color"
                          style={{ backgroundColor: p.color }}
                          aria-hidden
                        >
                          {p.name.trim().charAt(0).toLocaleUpperCase('tr')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-zinc-900">
                            <Highlight text={p.name} terms={terms} />
                          </span>
                          {p.description && (
                            <span className="block truncate text-[13px] text-zinc-500">
                              <Highlight text={snippet(p.description, terms)} terms={terms} />
                            </span>
                          )}
                        </span>
                        {p.archived && <span className="text-xs text-zinc-400">Arşivde</span>}
                      </ResultLink>
                    ))}
                  </ResultGroup>
                )}

                <TaskSection
                  title="Görevler"
                  tasks={data.tasks}
                  context="search"
                  expanded={expanded}
                  onToggle={(id) => setExpanded((cur) => (cur === id ? null : id))}
                  highlight={terms}
                />

                {data.notes.length + data.memos.length > 0 && (
                  <ResultGroup title="Notlar" count={data.notes.length + data.memos.length}>
                    {data.memos.map((m) => (
                      <ResultLink key={`memo-${m.id}`} to={`/notlar/liste?not=${m.id}`} align="start">
                        <NotebookPen className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                        <span className="min-w-0 flex-1">
                          <span className="mb-1 block text-xs font-medium text-zinc-500">
                            {formatLongDate(parseKey(m.date)!)}
                          </span>
                          <span className="block text-sm leading-relaxed whitespace-pre-line text-zinc-700">
                            <Highlight text={snippet(m.body, terms)} terms={terms} />
                          </span>
                        </span>
                      </ResultLink>
                    ))}
                    {data.notes.map((n) => (
                      <ResultLink key={n.date} to={`/gun/${n.date}`} align="start">
                        <NotebookPen className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                        <span className="min-w-0 flex-1">
                          <span className="mb-1 block text-xs font-medium text-zinc-500">
                            {formatLongDate(parseKey(n.date)!)}
                          </span>
                          <span className="block text-sm leading-relaxed whitespace-pre-line text-zinc-700">
                            <Highlight text={snippet(n.body, terms)} terms={terms} />
                          </span>
                        </span>
                      </ResultLink>
                    ))}
                  </ResultGroup>
                )}
              </>
            )
          )}
        </div>
      </Page>
    </Layout>
  )
}

function ResultGroup({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
        {title} <span className="font-medium text-zinc-300 tabular-nums">{count}</span>
      </h2>
      <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/80 bg-white shadow-card">{children}</ul>
    </section>
  )
}

function ResultLink({ to, align = 'center', children }: { to: string; align?: 'center' | 'start'; children: ReactNode }) {
  return (
    <li className="first:rounded-t-xl last:rounded-b-xl hover:bg-zinc-50/80">
      <Link
        to={to}
        className={`group flex gap-3 px-4 py-3 ${align === 'start' ? 'items-start' : 'items-center'}`}
      >
        {children}
        <ChevronRight className="size-4 shrink-0 self-center text-zinc-300 group-hover:text-zinc-500" />
      </Link>
    </li>
  )
}
