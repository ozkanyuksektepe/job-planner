import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Hourglass,
  Plus,
  Target,
} from 'lucide-react'
import Layout from '../components/Layout'
import { SelectionProvider } from '../components/Selection'
import TaskSection from '../components/TaskSection'
import { Button, Card, cn, Columns, EmptyState, Page, PageHeader, ProgressBar, Spinner } from '../components/ui'
import type { Task } from '../lib/api'
import { useProjects, useReview, useTasks, useUpdateWithUndo } from '../lib/hooks'
import { addDays, formatShortDate, parseKey, startOfWeek, toKey, todayKey } from '../lib/dates'
import { isClosed } from '../lib/tasks'
import { formatDuration, readCapacity, totalEstimate } from '../lib/time'

const monthFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long' })
const weekdayFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long' })

function weekTitle(monday: Date): string {
  const sunday = addDays(monday, 6)
  const year = sunday.getFullYear()
  return monday.getMonth() === sunday.getMonth()
    ? `${monday.getDate()} – ${sunday.getDate()} ${monthFmt.format(sunday)} ${year}`
    : `${monday.getDate()} ${monthFmt.format(monday)} – ${sunday.getDate()} ${monthFmt.format(sunday)} ${year}`
}

/**
 * The week a review opens on: on Monday the week that just ended (that is when one looks back),
 * otherwise the current one.
 */
function defaultWeek(today: Date): Date {
  const monday = startOfWeek(today)
  return today.getDay() === 1 ? addDays(monday, -7) : monday
}

/** Looking back on a week (what got done, what slipped, how the plan held) and planning the next. */
export default function ReviewPage() {
  const [params, setParams] = useSearchParams()
  const today = parseKey(todayKey())!
  const monday = startOfWeek(parseKey(params.get('hafta')) ?? defaultWeek(today))
  const from = toKey(monday)
  const to = toKey(addDays(monday, 6))
  const nextMonday = addDays(monday, 7)
  const thisWeek = toKey(startOfWeek(today))
  const isPast = to < todayKey()

  const { data: r, isPending } = useReview(from, to)
  const { data: projects } = useProjects()
  const updateWithUndo = useUpdateWithUndo()
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (id: number) => setExpanded((cur) => (cur === id ? null : id))

  const go = (d: Date) => setParams(toKey(d) === toKey(defaultWeek(today)) ? {} : { hafta: toKey(d) })

  // "Next week" is the one after the reviewed week, but never one already behind us.
  const planMonday = nextMonday < startOfWeek(today) ? startOfWeek(today) : nextMonday
  const moveOpen = (tasks: Task[]) =>
    updateWithUndo(
      tasks,
      { plan_date: toKey(planMonday) },
      `${tasks.length} görev ${formatShortDate(planMonday)} gününe taşındı`,
    )

  const planPct = r && r.planned_count > 0 ? Math.round((r.planned_done / r.planned_count) * 100) : null

  return (
    <Layout active="review">
      <Page split>
        <PageHeader
          eyebrow={from === thisWeek ? 'Bu hafta' : toKey(nextMonday) === thisWeek ? 'Geçen hafta' : undefined}
          title={weekTitle(monday)}
          description="Haftayı gözden geçirin: bitenler, kalanlar, sık ertelenenler; sonra gelecek haftayı planlayın."
          actions={
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" icon={ChevronLeft} onClick={() => go(addDays(monday, -7))} aria-label="Önceki hafta" />
              <Button size="sm" onClick={() => go(startOfWeek(today))} disabled={from === thisWeek}>
                Bu hafta
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={ChevronRight}
                onClick={() => go(nextMonday)}
                disabled={from >= thisWeek}
                aria-label="Sonraki hafta"
              />
            </div>
          }
        />

        {isPending || !r ? (
          <Spinner />
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Tile icon={CheckCircle2} label="Tamamlanan" value={r.completed.length} hint={`${r.created} görev eklendi`} />
              <Tile
                icon={Target}
                label="Plana uyum"
                value={planPct == null ? '–' : `%${planPct}`}
                hint={r.planned_count > 0 ? `${r.planned_count} planlı görev (ertelenenler dahil), ${r.planned_done} tamamlandı` : 'Haftaya görev planlanmamış'}
              />
              <Tile
                icon={Hourglass}
                label="Biten süre"
                value={r.done_minutes > 0 ? formatDuration(r.done_minutes) : '–'}
                hint={r.planned_minutes > 0 ? `${formatDuration(r.planned_minutes)} planlanmıştı` : 'Süre girilmemiş'}
              />
              <Tile
                icon={CalendarArrowUp}
                label="Açık kalan"
                value={r.open.length}
                hint={isPast ? 'Bu hafta ya da öncesine planlı' : 'Bugüne kadar planlı ya da bu hafta'}
                alert={isPast && r.open.length > 0}
              />
            </div>

            <Columns
              main={
                <>
                  <SelectionProvider ids={r.open.map((t) => t.id)}>
                    {r.open.length > 0 ? (
                      <TaskSection
                        title="Açık kalanlar"
                        tasks={r.open}
                        context="approval"
                        expanded={expanded}
                        onToggle={toggle}
                        selectToggle
                        action={
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={CalendarArrowUp}
                            onClick={() => moveOpen(r.open)}
                            title={`Açık kalanların hepsini ${formatShortDate(planMonday)} gününe taşı`}
                          >
                            Hepsini pazartesiye taşı
                          </Button>
                        }
                      />
                    ) : (
                      <EmptyState icon={ClipboardCheck} tone="success" title="Açık kalan görev yok">
                        Haftaya planladığınız her şey kapandı.
                      </EmptyState>
                    )}
                  </SelectionProvider>

                  {r.postponed.length > 0 && (
                    <SelectionProvider ids={r.postponed.map((t) => t.id)}>
                      <TaskSection
                        title="Sık ertelenenler"
                        tasks={r.postponed}
                        context="approval"
                        expanded={expanded}
                        onToggle={toggle}
                      />
                      <p className="mt-2 px-1 text-xs text-zinc-400">
                        Defalarca taşınan işler genelde fazla büyüktür ya da artık önemli değildir: alt adımlara bölün,
                        tarihini kaldırıp Sonraya bırakın ya da iptal edin.
                      </p>
                    </SelectionProvider>
                  )}

                  <Completed tasks={r.completed} />
                </>
              }
              aside={
                <>
                  <NextWeek monday={planMonday} />
                  <ProjectsDone
                    counts={r.projects}
                    projects={projects?.filter((p) => !p.archived || r.projects.some((c) => c.project_id === p.id)) ?? []}
                  />
                </>
              }
            />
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
  alert,
}: {
  icon: typeof CheckCircle2
  label: string
  value: ReactNode
  hint?: string
  alert?: boolean
}) {
  return (
    <div className={cn('rounded-xl border bg-white p-5 shadow-card', alert ? 'border-rose-200' : 'border-zinc-200/80')}>
      <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-500">
        <Icon className={cn('size-4', alert ? 'text-rose-500' : 'text-zinc-400')} />
        {label}
      </div>
      <div
        className={cn('mt-3 text-3xl font-semibold tracking-tight tabular-nums', alert ? 'text-rose-600' : 'text-zinc-900')}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-zinc-400">{hint}</div>}
    </div>
  )
}

const sectionTitle = 'mb-2.5 flex items-center gap-1.5 px-1 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase'

/** What got done, by the day it was done. */
function Completed({ tasks }: { tasks: Task[] }) {
  const { data: projects } = useProjects()
  const days = new Map<string, Task[]>()
  for (const t of tasks) {
    const day = toKey(new Date(t.completed_at!))
    days.set(day, [...(days.get(day) ?? []), t])
  }
  return (
    <section>
      <h2 className={sectionTitle}>
        Tamamlananlar <span className="font-medium text-zinc-300 tabular-nums">{tasks.length}</span>
      </h2>
      {tasks.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 px-4 py-6 text-center text-[13px] text-zinc-400">
          Bu hafta içinde tamamlanan görev yok.
        </p>
      ) : (
        <Card className="divide-y divide-zinc-100">
          {[...days].map(([day, list]) => (
            <div key={day} className="flex gap-4 px-4 py-3">
              <Link
                to={`/gun/${day}`}
                className="w-20 shrink-0 pt-0.5 text-xs font-medium text-zinc-500 capitalize hover:text-zinc-900"
              >
                {weekdayFmt.format(parseKey(day)!)}
                <span className="block font-normal text-zinc-400">{formatShortDate(parseKey(day)!).replace(/ \S+$/, '')}</span>
              </Link>
              <ul className="min-w-0 flex-1 space-y-1.5">
                {list.map((t) => {
                  const p = projects?.find((x) => x.id === t.project_id)
                  return (
                    <li key={t.id} className="flex items-center gap-2 text-sm text-zinc-700">
                      <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />
                      <span className="min-w-0 truncate">{t.title}</span>
                      {p && (
                        <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs text-zinc-400">
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: p.color }} />
                          {p.name}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </Card>
      )}
    </section>
  )
}

/** The week to plan: each day's open tasks and planned time against the day's capacity. */
function NextWeek({ monday }: { monday: Date }) {
  const from = toKey(monday)
  const to = toKey(addDays(monday, 6))
  const { data: tasks } = useTasks({ from, to })
  const capacity = readCapacity()
  const today = todayKey()
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))

  return (
    <section>
      <h2 className={sectionTitle}>Planlanan hafta · {weekTitle(monday).replace(/ \d{4}$/, '')}</h2>
      <Card className="divide-y divide-zinc-100">
        {days.map((d) => {
          const key = toKey(d)
          const open = (tasks ?? []).filter((t) => t.plan_date === key && !isClosed(t.status))
          const minutes = totalEstimate(open)
          const over = minutes > capacity
          return (
            <Link
              key={key}
              to={`/gun/${key}`}
              className={cn(
                'group flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-zinc-50',
                key < today && 'opacity-50',
              )}
            >
              <span className="w-24 shrink-0 text-zinc-700 capitalize">
                {weekdayFmt.format(d)}
                {key === today && <span className="ml-1.5 text-[11px] font-semibold text-accent-600">Bugün</span>}
              </span>
              <span className="text-xs text-zinc-400 tabular-nums">{formatShortDate(d).replace(/ \S+$/, '')}</span>
              <span className="ml-auto text-xs text-zinc-500 tabular-nums">
                {open.length > 0 ? `${open.length} görev` : '–'}
              </span>
              <span
                className={cn(
                  'w-16 text-right text-xs tabular-nums',
                  over ? 'font-medium text-rose-600' : 'text-zinc-400',
                )}
                title={over ? `Günlük ${formatDuration(capacity)}'i aşıyor` : undefined}
              >
                {minutes > 0 ? formatDuration(minutes) : ''}
              </span>
              <Plus className="size-3.5 text-zinc-300 opacity-0 transition-opacity group-hover:opacity-100" />
            </Link>
          )
        })}
      </Card>
    </section>
  )
}

/** Tasks completed this week per project, beside each project's overall progress. */
function ProjectsDone({
  counts,
  projects,
}: {
  counts: { project_id: number; done: number }[]
  projects: { id: number; name: string; color: string; stats: { total: number; done: number } }[]
}) {
  if (projects.length === 0) return null
  const doneOf = (id: number) => counts.find((c) => c.project_id === id)?.done ?? 0
  const sorted = [...projects].sort((a, b) => doneOf(b.id) - doneOf(a.id))
  return (
    <section>
      <h2 className={sectionTitle}>Projeler</h2>
      <Card className="divide-y divide-zinc-100">
        {sorted.map((p) => {
          const pct = p.stats.total ? Math.round((p.stats.done / p.stats.total) * 100) : 0
          const n = doneOf(p.id)
          return (
            <Link key={p.id} to={`/projeler/${p.id}`} className="block px-4 py-3 transition-colors hover:bg-zinc-50">
              <div className="flex items-center gap-2 text-sm">
                <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
                <span className="min-w-0 flex-1 truncate text-zinc-800">{p.name}</span>
                <span className={cn('text-xs tabular-nums', n > 0 ? 'font-medium text-emerald-600' : 'text-zinc-400')}>
                  {n > 0 ? `+${n} tamamlandı` : 'tamamlanan yok'}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <ProgressBar value={pct} color={p.color} className="flex-1" />
                <span className="w-16 text-right text-[11px] text-zinc-400 tabular-nums">
                  {p.stats.done}/{p.stats.total}
                </span>
              </div>
            </Link>
          )
        })}
      </Card>
    </section>
  )
}
