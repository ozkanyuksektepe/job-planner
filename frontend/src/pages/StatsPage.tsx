import { Link } from 'react-router-dom'
import { AlertTriangle, CalendarClock, CheckCircle2, Inbox, ListTodo } from 'lucide-react'
import type { ReactNode } from 'react'
import Layout from '../components/Layout'
import CompletedChart from '../components/CompletedChart'
import { Card, cn, Page, PageHeader, ProgressBar, Spinner } from '../components/ui'
import { useProjects, useStats } from '../lib/hooks'
import { addDays, parseKey, toKey, todayKey } from '../lib/dates'
import { STATUS_DOT, STATUS_LABEL, STATUS_ORDER } from '../lib/tasks'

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
      <Page wide>
        <PageHeader title="İstatistikler" description={`Görevlerinizin genel durumu ve son ${DAYS} gün.`} />

        {isPending || !st ? (
          <Spinner />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Tile icon={CheckCircle2} label="Bu hafta tamamlanan" value={week} hint="Pazartesiden bugüne" />
              <Tile icon={ListTodo} label="Açık görev" value={open} hint="Onaylı ve devam eden" />
              <Tile icon={Inbox} label="Onay bekleyen" value={st.by_status.draft} hint="İncelemek için tıklayın" to="/onay" />
              <Tile
                icon={AlertTriangle}
                label="Tarihi geçmiş"
                value={st.overdue}
                hint={st.overdue ? 'Planlanan günü geçmiş açık görev' : 'Geciken görev yok'}
                alert={st.overdue > 0}
              />
            </div>

            <Card className="p-6">
              <div className="mb-6 flex flex-wrap items-baseline gap-x-6 gap-y-1">
                <h2 className="mr-auto text-sm font-semibold text-zinc-900">Son {DAYS} günde tamamlanan</h2>
                <span className="text-[13px] text-zinc-500">
                  Toplam <b className="font-semibold text-zinc-900 tabular-nums">{total30}</b>
                </span>
                <span className="text-[13px] text-zinc-500">
                  Eklenen <b className="font-semibold text-zinc-900 tabular-nums">{st.created_in_range}</b>
                </span>
              </div>
              <CompletedChart data={st.completed_by_day} />
            </Card>

            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="p-6">
                <h2 className="mb-5 text-sm font-semibold text-zinc-900">Durumlara göre görevler</h2>
                <ul className="space-y-3">
                  {STATUS_ORDER.map((s) => {
                    const n = st.by_status[s]
                    return (
                      <li key={s} className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3 text-[13px]">
                        <span className="flex items-center gap-2 text-zinc-600">
                          <span className={cn('size-1.5 rounded-full', STATUS_DOT[s])} />
                          {STATUS_LABEL[s]}
                        </span>
                        {/* one hue for magnitude; the dot beside the label carries identity */}
                        <ProgressBar value={(n / statusMax) * 100} className="h-2" />
                        <span className="text-right font-semibold text-zinc-900 tabular-nums">{n}</span>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-6 flex items-center gap-1.5 border-t border-zinc-100 pt-4 text-xs text-zinc-500">
                  <CalendarClock className="size-3.5 text-zinc-400" />
                  Bugüne planlı açık görev: <b className="font-semibold text-zinc-900">{st.due_today}</b>
                </p>
              </Card>

              <Card className="p-6">
                <h2 className="mb-5 text-sm font-semibold text-zinc-900">Projeler</h2>
                {activeProjects.length === 0 ? (
                  <p className="text-sm text-zinc-500">
                    Aktif proje yok.{' '}
                    <Link to="/projeler" className="font-medium text-zinc-900 underline underline-offset-4">
                      Proje oluştur
                    </Link>
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {activeProjects.map((p) => {
                      const pct = p.stats.total ? Math.round((p.stats.done / p.stats.total) * 100) : 0
                      return (
                        <li key={p.id}>
                          <Link to={`/projeler/${p.id}`} className="group block">
                            <div className="mb-1.5 flex items-center gap-2 text-[13px]">
                              <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
                              <span className="flex-1 truncate font-medium text-zinc-700 group-hover:text-zinc-900">
                                {p.name}
                              </span>
                              <span className="text-xs text-zinc-500 tabular-nums">
                                {p.stats.done}/{p.stats.total} · %{pct}
                              </span>
                            </div>
                            <ProgressBar value={pct} color={p.color} />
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
      </Page>
    </Layout>
  )
}

function Tile({
  icon: Icon,
  label,
  value,
  hint,
  to,
  alert,
}: {
  icon: typeof CheckCircle2
  label: string
  value: number
  hint?: string
  to?: string
  alert?: boolean
}) {
  const body: ReactNode = (
    <>
      <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-500">
        <Icon className={cn('size-4', alert ? 'text-rose-500' : 'text-zinc-400')} />
        {label}
      </div>
      <div
        className={cn(
          'mt-3 text-3xl font-semibold tracking-tight tabular-nums',
          alert ? 'text-rose-600' : 'text-zinc-900',
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-zinc-400">{hint}</div>}
    </>
  )
  const cls = cn(
    'block rounded-xl border bg-white p-5 shadow-card',
    alert ? 'border-rose-200' : 'border-zinc-200/80',
  )
  return to ? (
    <Link to={to} className={cn(cls, 'transition hover:border-zinc-300 hover:shadow-pop')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
