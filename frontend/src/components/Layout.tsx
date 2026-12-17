import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarCheck, Inbox, FolderKanban, ListTodo, type LucideIcon } from 'lucide-react'

export type NavItem = {
  key: string
  label: string
  icon: LucideIcon
  to?: string
  /** Not built yet: shown greyed out with a "yakında" tag. */
  soon?: boolean
}

export const DAY_NAV: NavItem[] = [
  { key: 'plan', label: 'Günün planı', icon: ListTodo },
  { key: 'approval', label: 'Onay bekleyenler', icon: Inbox, soon: true },
  { key: 'projects', label: 'Projeler', icon: FolderKanban, soon: true },
]

type Props = {
  /** Where "Takvim" goes back to, e.g. /?ay=2026-12 */
  calendarHref: string
  active: string
  nav: NavItem[]
  children: ReactNode
}

export default function Layout({ calendarHref, active, nav, children }: Props) {
  return (
    <div className="flex h-full">
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <CalendarCheck className="size-6 text-indigo-600" />
          <span className="font-semibold tracking-tight text-slate-900">jobPlanner</span>
        </div>

        <nav className="flex flex-col gap-0.5 px-3">
          <Link
            to={calendarHref}
            className="mb-3 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="size-4" />
            Takvim
          </Link>

          {nav.map(({ key, label, icon: Icon, to, soon }) => {
            const isActive = key === active
            const cls = [
              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium',
              isActive
                ? 'bg-indigo-50 text-indigo-700'
                : soon
                  ? 'cursor-default text-slate-400'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            ].join(' ')
            const content = (
              <>
                <Icon className="size-4" />
                <span className="flex-1 truncate">{label}</span>
                {soon && <span className="text-[11px] font-normal text-slate-400">yakında</span>}
              </>
            )
            return to && !soon ? (
              <Link key={key} to={to} className={cls} aria-current={isActive ? 'page' : undefined}>
                {content}
              </Link>
            ) : (
              <div key={key} className={cls} aria-current={isActive ? 'page' : undefined} aria-disabled={soon}>
                {content}
              </div>
            )
          })}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  )
}
