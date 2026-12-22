import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  CalendarOff,
  ChartColumn,
  ClipboardCheck,
  LayoutTemplate,
  Tags,
  DatabaseBackup,
  Inbox,
  LayoutGrid,
  ListTodo,
  Menu,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useDraftTasks, useProjects, useUndatedTasks } from '../lib/hooks'
import { isClosed } from '../lib/tasks'
import { formatLongDate, formatWeekday } from '../lib/dates'
import { lastDay } from '../lib/lastDay'
import { cn, Kbd } from './ui'
import Logo from './Logo'
import ThemeToggle from './ThemeToggle'

/** Which sidebar entry is current: a section, or a project id. */
export type NavActive = 'day' | 'later' | 'approval' | 'projects' | 'notes' | 'search' | 'stats' | 'backup' | 'trash' | 'review' | 'templates' | 'tags' | number

type Props = {
  active: NavActive
  /** The day the "Günün planı" entry opens; defaults to today. */
  dayKey?: string
  /** Where "Takvim" goes, e.g. /?ay=2026-12 */
  calendarHref?: string
  children: ReactNode
}

// The sidebar can be collapsed to icons on wide screens (remembered); on narrow
// screens (< md) it is hidden behind a menu button and opens as a drawer.
const COLLAPSED_KEY = 'jobplanner.sidebarCollapsed'
const collapsedListeners = new Set<() => void>()
function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}
function setCollapsed(v: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, v ? '1' : '0')
  } catch {
    // storage unavailable: lasts until reload
  }
  collapsedListeners.forEach((l) => l())
}
function useCollapsed() {
  return useSyncExternalStore((l) => {
    collapsedListeners.add(l)
    return () => collapsedListeners.delete(l)
  }, readCollapsed)
}

export default function Layout(props: Props) {
  const collapsed = useCollapsed()
  const [drawer, setDrawer] = useState(false)
  const { pathname, search } = useLocation()
  const now = new Date()

  // A link followed in the drawer closes it.
  useEffect(() => setDrawer(false), [pathname, search])
  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])

  return (
    // --sidebar-w lets fixed overlays (the bulk selection bar) center on the content
    <div
      className={cn(
        'flex h-full [--sidebar-w:0px]',
        collapsed ? 'md:[--sidebar-w:3.75rem]' : 'md:[--sidebar-w:15rem]',
      )}
    >
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-r border-zinc-200/70 bg-zinc-50/70 transition-[width] duration-200 md:flex',
          collapsed ? 'w-[3.75rem]' : 'w-60',
        )}
      >
        <Sidebar {...props} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menü">
          <div className="drawer-backdrop absolute inset-0 bg-zinc-950/30" onClick={() => setDrawer(false)} />
          <aside className="drawer-panel absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-zinc-200/70 bg-zinc-50 shadow-pop">
            <Sidebar {...props} collapsed={false} onClose={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <main className="relative min-w-0 flex-1 overflow-y-auto bg-white">
        {/* narrow screens: a bar with the menu button in place of the sidebar */}
        <div className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-zinc-200/70 bg-white/90 px-2 backdrop-blur md:hidden">
          <button
            onClick={() => setDrawer(true)}
            className="flex size-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
            aria-label="Menüyü aç"
          >
            <Menu className="size-5" />
          </button>
          <Link to="/" className="flex items-center gap-2">
            <Logo />
            <span className="text-[15px] font-semibold tracking-tight text-zinc-900">jobPlanner</span>
          </Link>
          <Link
            to="/ara"
            className="ml-auto flex size-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"
            aria-label="Ara"
          >
            <Search className="size-[18px]" />
          </Link>
        </div>

        {/* today's date, top right; page headers start below it */}
        <div className="absolute top-3.5 right-5 hidden items-center gap-1.5 text-xs text-zinc-400 md:flex">
          <CalendarDays className="size-3.5" />
          Bugün:
          <span className="font-medium text-zinc-600">
            {formatLongDate(now)}, <span className="capitalize">{formatWeekday(now)}</span>
          </span>
        </div>
        {props.children}
      </main>
    </div>
  )
}

function Sidebar({
  active,
  dayKey,
  calendarHref = '/',
  collapsed,
  onToggle,
  onClose,
}: Omit<Props, 'children'> & { collapsed: boolean; onToggle?: () => void; onClose?: () => void }) {
  const { data: drafts } = useDraftTasks()
  const { data: undated } = useUndatedTasks()
  const laterCount = undated?.filter((t) => !isClosed(t.status)).length
  const { data: projects } = useProjects()
  const activeProjects = projects?.filter((p) => !p.archived) ?? []
  const c = collapsed

  return (
    <>
      <div className={cn('pt-4 pb-3', c ? 'px-2.5' : 'px-4')}>
        <div className={cn('flex items-center', c ? 'flex-col gap-2' : 'gap-2')}>
          <Link to="/" className="flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-1" title="Takvim">
            <Logo />
            {!c && <span className="text-[15px] font-semibold tracking-tight text-zinc-900">jobPlanner</span>}
          </Link>
          {onToggle && (
            <button
              onClick={onToggle}
              className={cn(
                'flex size-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700',
                !c && 'ml-auto',
              )}
              aria-label={c ? 'Menüyü genişlet' : 'Menüyü daralt'}
              title={c ? 'Menüyü genişlet' : 'Menüyü daralt'}
            >
              {c ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="ml-auto flex size-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-800"
              aria-label="Menüyü kapat"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <Link
          to="/ara"
          aria-current={active === 'search' ? 'page' : undefined}
          aria-label="Ara"
          title={c ? 'Ara (⌘K)' : undefined}
          className={cn(
            'mt-4 flex h-8 items-center gap-2 rounded-lg border bg-white text-[13px] shadow-xs transition-colors',
            c ? 'justify-center' : 'px-2.5',
            active === 'search'
              ? 'border-zinc-300 text-zinc-700'
              : 'border-zinc-200 text-zinc-400 hover:border-zinc-300 hover:text-zinc-600',
          )}
        >
          <Search className="size-3.5" />
          {!c && (
            <>
              <span className="flex-1">Ara…</span>
              <Kbd>⌘K</Kbd>
            </>
          )}
        </Link>
      </div>

      <nav className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto pb-4', c ? 'px-2.5' : 'px-3')}>
        <div className="space-y-0.5">
          <NavItem collapsed={c} to={calendarHref} icon={CalendarDays}>
            Takvim
          </NavItem>
          <NavItem collapsed={c} to={`/gun/${dayKey ?? lastDay()}`} icon={ListTodo} active={active === 'day'}>
            Günün planı
          </NavItem>
          <NavItem collapsed={c} to="/sonra" icon={CalendarOff} active={active === 'later'} count={laterCount}>
            Sonra
          </NavItem>
          <NavItem
            collapsed={c}
            to="/onay"
            icon={Inbox}
            active={active === 'approval'}
            count={drafts?.length}
            highlightCount
          >
            Onay bekleyenler
          </NavItem>
          <NavItem collapsed={c} to="/notlar" icon={NotebookPen} active={active === 'notes'}>
            Notlar
          </NavItem>
          <NavItem collapsed={c} to="/etiketler" icon={Tags} active={active === 'tags'}>
            Etiketler
          </NavItem>
          <NavItem collapsed={c} to="/sablonlar" icon={LayoutTemplate} active={active === 'templates'}>
            Şablonlar
          </NavItem>
          <NavItem collapsed={c} to="/haftalik" icon={ClipboardCheck} active={active === 'review'}>
            Haftalık değerlendirme
          </NavItem>
          <NavItem collapsed={c} to="/istatistik" icon={ChartColumn} active={active === 'stats'}>
            İstatistikler
          </NavItem>
          <NavItem collapsed={c} to="/yedek" icon={DatabaseBackup} active={active === 'backup'}>
            Yedekler
          </NavItem>
          <NavItem collapsed={c} to="/cop" icon={Trash2} active={active === 'trash'}>
            Çöp kutusu
          </NavItem>
        </div>

        {c ? (
          <div className="mx-2 my-4 border-t border-zinc-200/80" />
        ) : (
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
        )}
        <div className="space-y-0.5">
          <NavItem collapsed={c} to="/projeler" icon={LayoutGrid} active={active === 'projects'}>
            Tüm projeler
          </NavItem>
          {activeProjects.map((p) => (
            <NavItem
              collapsed={c}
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

      <div className={cn('border-t border-zinc-200/70', c ? 'p-2.5' : 'p-3')}>
        <ThemeToggle compact={c} />
      </div>
    </>
  )
}

function NavItem({
  to,
  icon: Icon,
  dot,
  active,
  count,
  highlightCount,
  collapsed,
  children,
}: {
  to: string
  icon?: LucideIcon
  dot?: string
  active?: boolean
  count?: number
  highlightCount?: boolean
  collapsed?: boolean
  children: string
}) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? (count ? `${children} (${count})` : children) : undefined}
      title={collapsed ? children : undefined}
      className={cn(
        'group relative flex h-8 items-center gap-2.5 rounded-lg text-[13px] font-medium transition-colors',
        collapsed ? 'justify-center' : 'px-2.5',
        active
          ? 'bg-white text-zinc-900 shadow-xs ring-1 ring-zinc-200/80'
          : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900',
      )}
    >
      {Icon && <Icon className={cn('size-4', active ? 'text-zinc-700' : 'text-zinc-400 group-hover:text-zinc-500')} />}
      {dot && (
        <span className="flex size-4 items-center justify-center">
          <span className={cn('rounded-full', collapsed ? 'size-2.5' : 'size-2')} style={{ backgroundColor: dot }} />
        </span>
      )}
      {!collapsed && <span className="flex-1 truncate">{children}</span>}
      {!!count &&
        (collapsed ? (
          <span
            className={cn(
              'absolute top-1 right-1.5 size-1.5 rounded-full',
              highlightCount ? 'bg-amber-500' : 'bg-zinc-400',
            )}
          />
        ) : (
          <span
            className={cn(
              'min-w-5 rounded-md px-1.5 text-center text-[11px] font-semibold tabular-nums',
              highlightCount ? 'bg-amber-100 text-amber-700' : 'text-zinc-400',
            )}
          >
            {count}
          </span>
        ))}
    </Link>
  )
}
