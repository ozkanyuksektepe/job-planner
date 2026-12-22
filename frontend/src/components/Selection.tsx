import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  CalendarArrowUp,
  CalendarDays,
  CalendarOff,
  Check,
  CheckCheck,
  Flag,
  Tag,
  FolderKanban,
  ListChecks,
  SquareCheck,
  Trash2,
  X,
} from 'lucide-react'
import type { Task, TaskPatch } from '../lib/api'
import { addDays, formatShortDate, parseKey, toKey, todayKey } from '../lib/dates'
import { qk, useDeleteTaskWithUndo, useTagWithUndo, useTags, useProjects, useUpdateWithUndo } from '../lib/hooks'
import { normalizeTag } from '../lib/tags'
import { PRIORITY_COLOR, PRIORITY_LABEL, isClosed } from '../lib/tasks'
import DateInput from './DateInput'
import { Button, cn } from './ui'

/**
 * Picking several tasks of a page to change them together. A page wraps its lists in a
 * SelectionProvider with the ids it shows, in order; rows read useSelection() to show
 * checkboxes, and the BulkBar at the bottom acts on the picked tasks.
 */
type Selection = {
  active: boolean
  ids: ReadonlySet<number>
  has: (id: number) => boolean
  /** Toggles one task; with range, everything between the last clicked task and this one. */
  toggle: (id: number, range?: boolean) => void
  start: () => void
  exit: () => void
  selectAll: () => void
  all: number[]
}

const SelectionContext = createContext<Selection | null>(null)

/** The page's selection, or null where tasks cannot be selected. */
export function useSelection() {
  return useContext(SelectionContext)
}

export function SelectionProvider({ ids: all, children }: { ids: number[]; children: ReactNode }) {
  const [active, setActive] = useState(false)
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set())
  const last = useRef<number | null>(null)

  // Tasks that left the page (moved, deleted elsewhere) drop out of the selection.
  const key = all.join(',')
  const ids = useMemo(() => {
    const shown = new Set(all)
    return new Set([...picked].filter((id) => shown.has(id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, key])

  const value = useMemo<Selection>(() => {
    const exit = () => {
      setActive(false)
      setPicked(new Set())
      last.current = null
    }
    return {
      active,
      ids,
      all,
      has: (id) => ids.has(id),
      start: () => setActive(true),
      exit,
      selectAll: () => {
        setActive(true)
        setPicked(new Set(all))
      },
      toggle: (id, range) => {
        setActive(true)
        setPicked((cur) => {
          const next = new Set(cur)
          const from = last.current != null ? all.indexOf(last.current) : -1
          const to = all.indexOf(id)
          if (range && from >= 0 && to >= 0) {
            const [a, b] = from < to ? [from, to] : [to, from]
            for (const x of all.slice(a, b + 1)) next.add(x)
          } else if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
        last.current = id
      },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ids, key])

  // Esc leaves selection mode (unless a field or menu has it).
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const el = e.target
      if (el instanceof Element && el.closest('input, textarea, select, dialog, [role="menu"]')) return
      value.exit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, value])

  return (
    <SelectionContext.Provider value={value}>
      {children}
      {active && (
        <>
          {/* room under the last row so the bar does not cover it */}
          <div aria-hidden className="h-14" />
          <BulkBar />
        </>
      )}
    </SelectionContext.Provider>
  )
}

/** "Seç" button that starts (or ends) selection mode; placed beside a list heading. */
export function SelectToggle() {
  const sel = useSelection()
  if (!sel || sel.all.length < 2) return null
  return (
    <button
      onClick={sel.active ? sel.exit : sel.start}
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs font-medium transition-colors',
        sel.active ? 'bg-accent-50 text-accent-700' : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700',
      )}
      title="Birden çok görev seç (⌘/Ctrl + tıklama da seçer)"
    >
      <SquareCheck className="size-3.5" />
      {sel.active ? 'Seçimi bitir' : 'Seç'}
    </button>
  )
}

/** The square checkbox a row shows in selection mode. */
export function SelectBox({ checked, onToggle }: { checked: boolean; onToggle: (range: boolean) => void }) {
  return (
    <button
      role="checkbox"
      aria-checked={checked}
      aria-label="Seç"
      onClick={(e) => onToggle(e.shiftKey)}
      className={cn(
        'mt-px flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-colors',
        checked ? 'border-accent-600 bg-accent-600 text-on-color' : 'border-zinc-300 hover:border-accent-500',
      )}
    >
      {checked && <Check className="size-3" strokeWidth={3.5} />}
    </button>
  )
}

/** The latest copy of each selected task, from whichever task list holds it. */
function useSelectedTasks(ids: ReadonlySet<number>): Task[] {
  const qc = useQueryClient()
  const found = new Map<number, Task>()
  for (const [, list] of qc.getQueriesData<Task[]>({ queryKey: qk.tasksAll })) {
    for (const t of list ?? []) if (ids.has(t.id) && !found.has(t.id)) found.set(t.id, t)
  }
  return [...found.values()]
}

type MenuName = 'move' | 'project' | 'priority' | 'tag' | null

/** Bottom bar with what can be done to the selected tasks. */
function BulkBar() {
  const sel = useSelection()!
  const tasks = useSelectedTasks(sel.ids)
  const updateWithUndo = useUpdateWithUndo()
  const del = useDeleteTaskWithUndo()
  const tagWithUndo = useTagWithUndo()
  const { data: projects } = useProjects()
  const { data: knownTags } = useTags()
  const [newTag, setNewTag] = useState('')
  const [menu, setMenu] = useState<MenuName>(null)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.body.dataset.bulkBar = ''
    return () => {
      delete document.body.dataset.bulkBar
    }
  }, [])

  useEffect(() => {
    if (!menu) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setMenu(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [menu])

  const n = tasks.length
  const open = tasks.filter((t) => !isClosed(t.status))
  const drafts = tasks.filter((t) => t.status === 'draft')

  const apply = (list: Task[], patch: TaskPatch, message: string) => {
    if (list.length === 0) return
    updateWithUndo(list, patch, message)
    sel.exit()
  }
  const moveTo = (date: string) =>
    apply(
      tasks.filter((t) => t.plan_date !== date),
      { plan_date: date },
      `${n} görev taşındı (${formatShortDate(parseKey(date)!)})`,
    )

  // A tag all selected tasks have is taken off; otherwise it is added to those without it.
  const toggleTag = (tag: string) => {
    const all = tasks.every((t) => t.tags.includes(tag))
    tagWithUndo(
      tasks,
      (tags) => (all ? tags.filter((x) => x !== tag) : [...tags, tag].slice(0, 10)),
      (count) => (all ? `${count} görevden @${tag} kaldırıldı` : `${count} göreve @${tag} eklendi`),
    )
    setNewTag('')
    sel.exit()
  }

  const today = todayKey()
  const tomorrow = toKey(addDays(new Date(), 1))
  const activeProjects = projects?.filter((p) => !p.archived) ?? []

  const item =
    'flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-zinc-700 outline-none hover:bg-zinc-100 focus-visible:bg-zinc-100'
  const menuBox =
    'absolute bottom-full left-1/2 z-50 mb-2 w-52 -translate-x-1/2 rounded-lg border border-zinc-200/80 bg-white p-1 shadow-pop'

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center pr-4 pl-[calc(var(--sidebar-w,0px)+1rem)]">
      <div
        ref={root}
        role="toolbar"
        aria-label="Seçili görevler"
        className="pointer-events-auto flex max-w-full items-center gap-1 rounded-xl border border-zinc-200/80 bg-white p-1.5 shadow-pop"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && menu) {
            e.preventDefault()
            setMenu(null)
          }
        }}
      >
        <span className="px-2 text-[13px] font-medium whitespace-nowrap text-zinc-900 tabular-nums">
          {n === 0 ? 'Görev seçin' : `${n} seçili`}
        </span>
        {n < sel.all.length && (
          <Button size="sm" variant="ghost" icon={ListChecks} onClick={sel.selectAll}>
            <span className="sr-only sm:not-sr-only">Tümü</span>
          </Button>
        )}
        <span className="mx-1 h-5 w-px bg-zinc-200" />

        <Button
          size="sm"
          variant="ghost"
          icon={Check}
          disabled={open.length === 0}
          onClick={() => apply(open, { status: 'done' }, `${open.length} görev tamamlandı`)}
        >
          <span className="sr-only sm:not-sr-only">Tamamla</span>
        </Button>
        {drafts.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            icon={CheckCheck}
            onClick={() => apply(drafts, { status: 'approved' }, `${drafts.length} görev onaylandı`)}
          >
            <span className="sr-only sm:not-sr-only">Onayla</span>
          </Button>
        )}

        <div className="relative">
          <Button
            size="sm"
            variant="ghost"
            icon={CalendarArrowUp}
            disabled={n === 0}
            aria-haspopup="menu"
            aria-expanded={menu === 'move'}
            onClick={() => setMenu(menu === 'move' ? null : 'move')}
          >
            <span className="sr-only sm:not-sr-only">Taşı</span>
          </Button>
          {menu === 'move' && (
            <div role="menu" aria-label="Taşı" className={menuBox}>
              <button role="menuitem" className={item} onClick={() => moveTo(today)}>
                <CalendarDays className="size-3.5 text-zinc-400" /> Bugüne
              </button>
              <button role="menuitem" className={item} onClick={() => moveTo(tomorrow)}>
                <CalendarDays className="size-3.5 text-zinc-400" /> Yarına
              </button>
              <button
                role="menuitem"
                className={item}
                onClick={() =>
                  apply(
                    tasks.filter((t) => t.plan_date != null),
                    { plan_date: null },
                    `${n} görev Sonraya bırakıldı`,
                  )
                }
              >
                <CalendarOff className="size-3.5 text-zinc-400" /> Sonraya (tarihsiz)
              </button>
              <label className={cn(item, 'cursor-default justify-between')}>
                <span>Tarih seç</span>
                <DateInput
                  value={null}
                  onSave={moveTo}
                  saveOnBlur={false}
                  title="Takvimden seçin ya da yazıp Enter'a basın"
                  className="rounded border border-zinc-200 bg-white px-1 text-xs text-zinc-700"
                />
              </label>
            </div>
          )}
        </div>

        <div className="relative">
          <Button
            size="sm"
            variant="ghost"
            icon={FolderKanban}
            disabled={n === 0}
            aria-haspopup="menu"
            aria-expanded={menu === 'project'}
            onClick={() => setMenu(menu === 'project' ? null : 'project')}
          >
            <span className="sr-only sm:not-sr-only">Proje</span>
          </Button>
          {menu === 'project' && (
            <div role="menu" aria-label="Proje" className={cn(menuBox, 'max-h-72 overflow-y-auto')}>
              {activeProjects.map((p) => (
                <button
                  key={p.id}
                  role="menuitem"
                  className={item}
                  onClick={() =>
                    apply(
                      tasks.filter((t) => t.project_id !== p.id),
                      { project_id: p.id },
                      `${n} görev “${p.name}” projesine eklendi`,
                    )
                  }
                >
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
              <button
                role="menuitem"
                className={cn(item, 'text-zinc-500')}
                onClick={() =>
                  apply(
                    tasks.filter((t) => t.project_id != null),
                    { project_id: null },
                    `${n} görev projeden çıkarıldı`,
                  )
                }
              >
                <span className="size-2 shrink-0 rounded-full border border-zinc-300" />
                Projesiz
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <Button
            size="sm"
            variant="ghost"
            icon={Flag}
            disabled={n === 0}
            aria-haspopup="menu"
            aria-expanded={menu === 'priority'}
            onClick={() => setMenu(menu === 'priority' ? null : 'priority')}
          >
            <span className="sr-only sm:not-sr-only">Öncelik</span>
          </Button>
          {menu === 'priority' && (
            <div role="menu" aria-label="Öncelik" className={cn(menuBox, 'w-40')}>
              {[3, 2, 1, 0].map((p) => (
                <button
                  key={p}
                  role="menuitem"
                  className={item}
                  onClick={() =>
                    apply(
                      tasks.filter((t) => t.priority !== p),
                      { priority: p },
                      `${n} görevin önceliği: ${PRIORITY_LABEL[p]}`,
                    )
                  }
                >
                  <Flag className={cn('size-3.5', p ? cn('fill-current', PRIORITY_COLOR[p]) : 'text-zinc-300')} />
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <Button
            size="sm"
            variant="ghost"
            icon={Tag}
            disabled={n === 0}
            aria-haspopup="menu"
            aria-expanded={menu === 'tag'}
            onClick={() => setMenu(menu === 'tag' ? null : 'tag')}
          >
            <span className="sr-only sm:not-sr-only">Etiket</span>
          </Button>
          {menu === 'tag' && (
            <div role="menu" aria-label="Etiket" className={cn(menuBox, 'max-h-72 overflow-y-auto')}>
              <form
                className="p-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  const tag = normalizeTag(newTag)
                  if (!tag) return
                  if (tasks.every((t) => t.tags.includes(tag))) setNewTag('')
                  else toggleTag(tag)
                }}
              >
                <input
                  autoFocus
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Yeni etiket + Enter"
                  aria-label="Yeni etiket"
                  className="h-7 w-full rounded-md border border-zinc-200 bg-white px-2 text-[13px] text-zinc-900 outline-none focus:border-zinc-400"
                />
              </form>
              {knownTags?.map((k) => {
                const all = n > 0 && tasks.every((t) => t.tags.includes(k.tag))
                return (
                  <button
                    key={k.tag}
                    role="menuitemcheckbox"
                    aria-checked={all}
                    className={item}
                    onClick={() => toggleTag(k.tag)}
                  >
                    <Check className={cn('size-3.5 text-zinc-500', !all && 'invisible')} />
                    <span className="truncate">@{k.tag}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          disabled={n === 0}
          className="hover:bg-rose-50 hover:text-rose-600"
          onClick={() => {
            del(tasks)
            sel.exit()
          }}
        >
          <span className="sr-only sm:not-sr-only">Sil</span>
        </Button>

        <span className="mx-1 h-5 w-px bg-zinc-200" />
        <button
          onClick={sel.exit}
          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          aria-label="Seçimi bitir"
          title="Seçimi bitir (Esc)"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
