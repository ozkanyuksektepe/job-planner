import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarCheck, FolderKanban, Inbox, ListTodo, NotebookPen, Search, ChartColumn, type LucideIcon } from 'lucide-react'
import { useDraftTasks, useProjects } from '../lib/hooks'
import { todayKey } from '../lib/dates'

/** Which sidebar entry is current: a section, or a project id. */
export type NavActive = 'day' | 'approval' | 'projects' | 'notes' | 'search' | 'stats' | number

type Props = {
  active: NavActive
  /** The day the "Günün planı" entry opens; defaults to today. */
  dayKey?: string
  /** Where "Takvim" goes back to, e.g. /?ay=2026-12 */
  calendarHref?: string
  children: ReactNode
}

export default function Layout({ active, dayKey, calendarHref = '/', children }: Props) {
  const { data: drafts } = useDraftTasks()
  const { data: projects } = useProjects()
  const activeProjects = projects?.filter((p) => !p.archived) ?? []

  return (
    <div className="flex h-full">
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
        <Link to="/" className="flex items-center gap-2.5 px-5 py-5">
          <CalendarCheck className="size-6 text-indigo-600" />
          <span className="font-semibold tracking-tight text-slate-900">jobPlanner</span>
        </Link>

        <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-4">
          <Link
            to="/ara"
            aria-current={active === 'search' ? 'page' : undefined}
            className={`mb-2 flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-sm ${
              active === 'search'
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
            }`}
          >
            <Search className="size-4" />
            <span className="flex-1">Ara…</span>
            <kbd className="rounded border border-slate-200 px-1 font-sans text-[10px] text-slate-400">⌘K</kbd>
          </Link>
          <Link
            to={calendarHref}
            className="mb-3 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="size-4" />
            Takvim
          </Link>

          <NavLink to={`/gun/${dayKey ?? todayKey()}`} icon={ListTodo} active={active === 'day'}>
            Günün planı
          </NavLink>
          <NavLink to="/onay" icon={Inbox} active={active === 'approval'} count={drafts?.length}>
            Onay bekleyenler
          </NavLink>
          <NavLink to="/notlar" icon={NotebookPen} active={active === 'notes'}>
            Notlar
          </NavLink>
          <NavLink to="/istatistik" icon={ChartColumn} active={active === 'stats'}>
            İstatistikler
          </NavLink>
          <NavLink to="/projeler" icon={FolderKanban} active={active === 'projects'}>
            Projeler
          </NavLink>

          {activeProjects.length > 0 && (
            <ul className="mt-1 ml-5 space-y-0.5 border-l border-slate-100 pl-2">
              {activeProjects.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/projeler/${p.id}`}
                    aria-current={active === p.id ? 'page' : undefined}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
                      active === p.id
                        ? 'bg-indigo-50 font-medium text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                    <span className="flex-1 truncate">{p.name}</span>
                    {p.stats.draft > 0 && (
                      <span className="text-xs text-amber-600" title="Onay bekleyen">
                        {p.stats.draft}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  )
}

function NavLink({
  to,
  icon: Icon,
  active,
  count,
  children,
}: {
  to: string
  icon: LucideIcon
  active: boolean
  count?: number
  children: ReactNode
}) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
        active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <Icon className="size-4" />
      <span className="flex-1 truncate">{children}</span>
      {!!count && (
        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-700">{count}</span>
      )}
    </Link>
  )
}
