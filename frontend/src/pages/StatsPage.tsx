import { Link } from 'react-router-dom'
import { AlertTriangle, CalendarClock, CheckCircle2, Inbox, ListTodo } from 'lucide-react'
import type { ReactNode } from 'react'
import Layout from '../components/Layout'
import CompletedChart from '../components/CompletedChart'
import { useProjects, useStats } from '../lib/hooks'
import { addDays, parseKey, toKey, todayKey } from '../lib/dates'
import { STATUS_LABEL, STATUS_ORDER } from '../lib/tasks'

const DAYS = 30

export default function StatsPage() {
  const today = todayKey()
  const { data: st, isPending } = useStats(today, DAYS)
  const { data: projects } = useProjects()

  // Monday of this week (local), for the "this week" tile.
  const t = parseKey(today)!
  const monday = toKey(addDays(t, -((t.getDay() + 6) % 7)))
  const week = st?.completed_by_day.filter((d) => d.date >= monday).reduce((a, d) => a + d.count, 0) ?? 0
  const total30 = st?.completed_by_day.reduce((a, d) => a + d.count, 0) ?? 0
  const open = st ? st.by_status.approved + st.by_status.in_progress : 0
  const statusMax = st ? Math.max(1, ...STATUS_ORDER.map((s) => st.by_status[s])) : 1
  const activeProjects = projects?.filter((p) => !p.archived) ?? []

  return (
    <Layout active="stats">
      <div className="mx-auto max-w-4xl px-6 py-8 sm:px-10">
        <header className="mb-6">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">İstatistikler</h1>
          <p className="mt-1 text-sm text-slate-500">Görevlerinizin genel durumu ve son {DAYS} gün.</p>
        </header>

        {isPending || !st ? (
          <p className="py-8 text-center text-sm text-slate-400">Yükleniyor…</p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile icon={<CheckCircle2 className="size-4 text-emerald-600" />} label="Bu hafta tamamlanan" value={week} />
              <Tile icon={<ListTodo className="size-4 text-indigo-600" />} label="Açık görev" value={open} hint="Onaylı + devam eden" />
              <Tile
                icon={<Inbox className="size-4 text-amber-600" />}
                label="Onay bekleyen"
                value={st.by_status.draft}
                to="/onay"
              />
              <Tile
                icon={<AlertTriangle className="size-4 text-rose-600" />}
                label="Tarihi geçmiş"
                value={st.overdue}
                hint={st.overdue ? 'Planlanan günü geçmiş açık görev' : 'Geciken görev yok'}
                alert={st.overdue > 0}
              />
            </div>

            <Card
              title={`Son ${DAYS} günde tamamlanan`}
              aside={
                <span className="text-sm text-slate-500">
                  Toplam <b className="text-slate-800">{total30}</b> · eklenen <b className="text-slate-800">{st.created_in_range}</b>
                </span>
              }
            >
              <CompletedChart data={st.completed_by_day} />
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Durumlara göre görevler">
                <ul className="space-y-2.5">
                  {STATUS_ORDER.map((s) => {
                    const n = st.by_status[s]
                    return (
                      <li key={s} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3 text-sm">
                        <span className="text-slate-600">{STATUS_LABEL[s]}</span>
                        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-500"
                            style={{ width: `${(n / statusMax) * 100}%` }}
                          />
                        </div>
                        <span className="text-right font-medium text-slate-800 tabular-nums">{n}</span>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
                  <CalendarClock className="size-3.5" />
                  Bugüne planlı açık görev: <b className="text-slate-700">{st.due_today}</b>
                </p>
              </Card>

              <Card title="Projeler">
                {activeProjects.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Aktif proje yok.{' '}
                    <Link to="/projeler" className="text-indigo-600 hover:underline">
                      Proje oluştur
                    </Link>
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {activeProjects.map((p) => {
                      const pct = p.stats.total ? Math.round((p.stats.done / p.stats.total) * 100) : 0
                      return (
                        <li key={p.id}>
                          <Link to={`/projeler/${p.id}`} className="group block">
                            <div className="mb-1 flex items-center gap-2 text-sm">
                              <span className="size-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                              <span className="flex-1 truncate text-slate-700 group-hover:text-indigo-700">{p.name}</span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                {p.stats.done}/{p.stats.total} · %{pct}
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: p.color }} />
                            </div>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}

function Tile({
  icon,
  label,
  value,
  hint,
  to,
  alert,
}: {
  icon: ReactNode
  label: string
  value: number
  hint?: string
  to?: string
  alert?: boolean
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        {icon}
        {label}
      </div>
      <div className={`mt-2 text-3xl font-semibold tabular-nums ${alert ? 'text-rose-700' : 'text-slate-900'}`}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
    </>
  )
  const cls = `block rounded-xl border bg-white px-4 py-3 shadow-sm ${
    alert ? 'border-rose-200' : 'border-slate-200'
  }`
  return to ? (
    <Link to={to} className={`${cls} hover:border-indigo-200 hover:shadow`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold text-slate-800">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}
