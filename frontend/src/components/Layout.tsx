import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarDays,
  ChartColumn,
  DatabaseBackup,
  Inbox,
  LayoutGrid,
  ListTodo,
  NotebookPen,
  Plus,
  Search,
  type LucideIcon,
} from 'lucide-react'
import { useDraftTasks, useProjects } from '../lib/hooks'
import { formatLongDate, formatWeekday } from '../lib/dates'
import { lastDay } from '../lib/lastDay'
import { cn, Kbd } from './ui'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'

/** Which sidebar entry is current: a section, or a project id. */
export type NavActive = 'day' | 'approval' | 'projects' | 'notes' | 'search' | 'stats' | 'backup' | number

type Props = {
  active: NavActive
  /** The day the "Günün planı" entry opens; defaults to today. */
  dayKey?: string
  /** Where "Takvim" goes, e.g. /?ay=2026-12 */
  calendarHref?: string
  children: ReactNode
}

export default function Layout({ active, dayKey, calendarHref = '/', children }: Props) {
  const { data: drafts } = useDraftTasks()
  const { data: projects } = useProjects()
  const activeProjects = projects?.filter((p) => !p.archived) ?? []
  const now = new Date()

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-zinc-200/70 bg-zinc-50/70">
        <div className="px-4 pt-4 pb-3">
          <Link to="/" className="flex items-center gap-2.5 rounded-lg px-1 py-1">
            <Logo />
            <span className="text-[15px] font-semibold tracking-tight text-zinc-900">jobPlanner</span>
          </Link>

          <Link
            to="/ara"
            aria-current={active === 'search' ? 'page' : undefined}
            className={cn(
              'mt-4 flex h-8 items-center gap-2 rounded-lg border bg-white px-2.5 text-[13px] shadow-xs transition-colors',
              active === 'search'
                ? 'border-zinc-300 text-zinc-700'
                : 'border-zinc-200 text-zinc-400 hover:border-zinc-300 hover:text-zinc-600',
            )}
          >
            <Search className="size-3.5" />
            <span className="flex-1">Ara…</span>
            <Kbd>⌘K</Kbd>
          </Link>
        </div>

        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-4">
          <div className="space-y-0.5">
            <NavItem to={calendarHref} icon={CalendarDays}>
              Takvim
            </NavItem>
            <NavItem to={`/gun/${dayKey ?? lastDay()}`} icon={ListTodo} active={active === 'day'}>
              Günün planı
            </NavItem>
            <NavItem to="/onay" icon={Inbox} active={active === 'approval'} count={drafts?.length} highlightCount>
              Onay bekleyenler
            </NavItem>
            <NavItem to="/notlar" icon={NotebookPen} active={active === 'notes'}>
              Notlar
            </NavItem>
            <NavItem to="/istatistik" icon={ChartColumn} active={active === 'stats'}>
              İstatistikler
            </NavItem>
            <NavItem to="/yedek" icon={DatabaseBackup} active={active === 'backup'}>
              Yedekler
            </NavItem>
          </div>

          <div className="mt-6 mb-1 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Projeler</span>
            <Link
              to="/projeler"
              className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700"
              aria-label="Tüm projeler"
              title="Tüm projeler"
            >
              <Plus className="size-3.5" />
            </Link>
          </div>
          <div className="space-y-0.5">
            <NavItem to="/projeler" icon={LayoutGrid} active={active === 'projects'}>
              Tüm projeler
            </NavItem>
            {activeProjects.map((p) => (
              <NavItem
                key={p.id}
                to={`/projeler/${p.id}`}
                active={active === p.id}
                dot={p.color}
                count={p.stats.draft || undefined}
              >
                {p.name}
              </NavItem>
            ))}
          </div>
        </nav>

        <div className="border-t border-zinc-200/70 p-3">
          <ThemeToggle />
        </div>
      </aside>

      <main className="relative min-w-0 flex-1 overflow-y-auto bg-white">
        {/* today's date, top right; page headers start below it */}
        <div className="absolute top-3.5 right-5 flex items-center gap-1.5 text-xs text-zinc-400">
          <CalendarDays className="size-3.5" />
          Bugün:
          <span className="font-medium text-zinc-600">
            {formatLongDate(now)}, <span className="capitalize">{formatWeekday(now)}</span>
          </span>
        </div>
        {children}
      </main>
    </div>
  )
}

function NavItem({
  to,
  icon: Icon,
  dot,
  active,
  count,
  highlightCount,
  children,
}: {
  to: string
  icon?: LucideIcon
  dot?: string
  active?: boolean
  count?: number
  highlightCount?: boolean
  children: ReactNode
}) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors',
        active
          ? 'bg-white text-zinc-900 shadow-xs ring-1 ring-zinc-200/80'
          : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900',
      )}
    >
      {Icon && <Icon className={cn('size-4', active ? 'text-zinc-700' : 'text-zinc-400 group-hover:text-zinc-500')} />}
      {dot && (
        <span className="flex size-4 items-center justify-center">
          <span className="size-2 rounded-full" style={{ backgroundColor: dot }} />
        </span>
      )}
      <span className="flex-1 truncate">{children}</span>
      {!!count && (
        <span
          className={cn(
            'min-w-5 rounded-md px-1.5 text-center text-[11px] font-semibold tabular-nums',
            highlightCount ? 'bg-amber-100 text-amber-700' : 'text-zinc-400',
          )}
        >
          {count}
        </span>
      )}
    </Link>
  )
}
