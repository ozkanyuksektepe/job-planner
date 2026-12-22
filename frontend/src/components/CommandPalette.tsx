import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ClipboardCheck,
  CornerDownLeft,
  DatabaseBackup,
  FileText,
  FolderPlus,
  Inbox,
  Keyboard,
  LayoutGrid,
  ListTodo,
  Moon,
  NotebookPen,
  Plus,
  Search,
  Sun,
  Trash2,
  LayoutTemplate,
  Tags,
  Tag,
  type LucideIcon,
} from 'lucide-react'
import ProjectDialog from './ProjectDialog'
import { QUICK_ADD_ID } from './QuickAdd'
import { cn, Kbd } from './ui'
import { api, type ApplyTemplate, type Task } from '../lib/api'
import { useApplyTemplate, useCreateTask, useProjects, useSearch, useTags, useTemplates } from '../lib/hooks'
import { addDays, formatShortDate, parseKey, startOfWeek, toKey, todayKey } from '../lib/dates'
import { closeOverlay, openOverlay, useOverlay } from '../lib/palette'
import { parseQuickAdd, templateTitle } from '../lib/quickParse'
import { fold, searchTerms } from '../lib/search'
import { tagHref } from '../lib/tags'
import { STATUS_DOT, STATUS_LABEL } from '../lib/tasks'
import { useTheme } from '../lib/theme'
import { toast } from '../lib/toast'
import { plainText } from '../lib/markdown'

type Item = {
  id: string
  group: string
  label: ReactNode
  /** Matched against the query (folded); defaults to the label when it is a string. */
  text?: string
  icon: LucideIcon
  iconColor?: string
  hint?: ReactNode
  run: () => void
}

/** Where a task lives: its day, or the Sonra list; the row opens there. */
export const taskHref = (t: Pick<Task, 'id' | 'plan_date'>) =>
  `${t.plan_date ? `/gun/${t.plan_date}` : '/sonra'}?gorev=${t.id}`

/** The command palette (⌘K), the shortcut list (?) and the new-project dialog opened from the palette. */
export default function CommandPalette() {
  const overlay = useOverlay()
  const [newProject, setNewProject] = useState(false)
  return (
    <>
      {overlay === 'palette' && <Palette onNewProject={() => setNewProject(true)} />}
      {overlay === 'shortcuts' && <ShortcutsHelp />}
      <ProjectDialog open={newProject} onClose={() => setNewProject(false)} />
    </>
  )
}

/** A native dialog shown at once (modal: focus stays inside, Esc closes). */
function Overlay({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={closeOverlay}
      onClick={(e) => e.target === ref.current && closeOverlay()}
      className={cn(
        'mx-auto mt-[12vh] mb-auto overflow-hidden rounded-2xl outline-none border border-zinc-200/80 bg-white p-0 shadow-pop backdrop:bg-zinc-950/25 backdrop:backdrop-blur-[2px]',
        wide ? 'w-[min(40rem,calc(100vw-2rem))]' : 'w-[min(36rem,calc(100vw-2rem))]',
      )}
    >
      {children}
    </dialog>
  )
}

function Palette({ onNewProject }: { onNewProject: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const { data: projects } = useProjects()
  const [theme, setTheme] = useTheme()
  const create = useCreateTask()
  const apply = useApplyTemplate()
  const { data: templates } = useTemplates()
  const { data: tags } = useTags()

  /**
   * Adds a task from a template to day (with what was typed instead of its fields) and opens it.
   * The palette closes first, so this waits on the promise: mutate's own callbacks do not run
   * once the component is gone. Errors are shown by the global mutation error toast.
   */
  const addFromTemplate = (id: number, day: string, input: Omit<ApplyTemplate, 'plan_date'> = {}) => {
    closeOverlay()
    apply.mutateAsync({ id, input: { plan_date: day, ...input } }).then(
      (t) => {
        toast({ message: `Şablondan eklendi: ${formatShortDate(parseKey(day)!)}` })
        navigate(taskHref(t))
      },
      () => {},
    )
  }

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 150)
    return () => clearTimeout(t)
  }, [q])
  const { data: found } = useSearch(debounced.length >= 2 ? debounced : '')

  const today = todayKey()
  const go = (to: string) => () => {
    closeOverlay()
    navigate(to)
  }

  const commands: Item[] = useMemo(() => {
    const tomorrow = toKey(addDays(parseKey(today)!, 1))
    const page = (id: string, label: string, to: string, icon: LucideIcon, text = ''): Item => ({
      id,
      group: 'Git',
      label,
      text: `${label} ${text}`,
      icon,
      run: go(to),
    })
    return [
      page('today', 'Bugün', `/gun/${today}`, ListTodo, 'günün planı gün'),
      page('tomorrow', 'Yarın', `/gun/${tomorrow}`, ListTodo, 'gün'),
      page('calendar', 'Takvim', '/', CalendarDays, 'ay ana sayfa'),
      page('week', 'Bu haftanın takvimi', `/?hafta=${toKey(startOfWeek(parseKey(today)!))}`, CalendarDays, 'hafta görünümü'),
      page('later', 'Sonra', '/sonra', CalendarOff, 'tarihsiz'),
      page('approval', 'Onay bekleyenler', '/onay', Inbox, 'taslak onay'),
      page('projects', 'Projeler', '/projeler', LayoutGrid),
      page('review', 'Haftalık değerlendirme', '/haftalik', ClipboardCheck, 'hafta özet'),
      page('notes', 'Notlar', '/notlar', NotebookPen),
      page('stats', 'İstatistikler', '/istatistik', BarChart3, 'grafik'),
      page('backups', 'Yedekler', '/yedek', DatabaseBackup, 'yedek geri yükle csv dışa aktar'),
      page('templates', 'Şablonlar', '/sablonlar', LayoutTemplate, 'şablon hazır görev'),
      page('tags', 'Etiketler', '/etiketler', Tags, 'etiket'),
      page('trash', 'Çöp kutusu', '/cop', Trash2, 'silinenler geri getir'),
      {
        id: 'new-task',
        group: 'Eylemler',
        label: 'Bugüne görev ekle',
        text: 'yeni görev ekle bugün',
        icon: Plus,
        hint: <Kbd>N</Kbd>,
        run: () => {
          closeOverlay()
          navigate(`/gun/${today}`)
          setTimeout(() => document.getElementById(QUICK_ADD_ID)?.focus(), 50)
        },
      },
      {
        id: 'new-project',
        group: 'Eylemler',
        label: 'Yeni proje',
        text: 'yeni proje oluştur',
        icon: FolderPlus,
        run: () => {
          closeOverlay()
          onNewProject()
        },
      },
      {
        id: 'theme',
        group: 'Eylemler',
        label: theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç',
        text: 'tema koyu açık dark light gece',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          setTheme(theme === 'dark' ? 'light' : 'dark')
          closeOverlay()
        },
      },
      {
        id: 'backup',
        group: 'Eylemler',
        label: 'Şimdi yedekle',
        text: 'yedek al',
        icon: DatabaseBackup,
        run: () => {
          closeOverlay()
          api.createBackup().then(
            (b) => toast({ message: b.mirror_error ? 'Yedek alındı ama ikinci klasöre kopyalanamadı' : 'Yedek alındı' }),
            (e: Error) => toast({ message: `Yedek alınamadı: ${e.message}` }),
          )
        },
      },
      {
        id: 'shortcuts',
        group: 'Eylemler',
        label: 'Klavye kısayolları',
        text: 'kısayol tuş klavye yardım',
        icon: Keyboard,
        hint: <Kbd>?</Kbd>,
        run: () => openOverlay('shortcuts'),
      },
      ...(projects ?? [])
        .filter((p) => !p.archived)
        .map(
          (p): Item => ({
            id: `project-${p.id}`,
            group: 'Projeler',
            label: p.name,
            text: `${p.name} proje`,
            icon: LayoutGrid,
            iconColor: p.color,
            run: go(`/projeler/${p.id}`),
          }),
        ),
      ...(tags ?? []).map(
        (t): Item => ({
          id: `tag-${t.tag}`,
          group: 'Etiketler',
          label: `@${t.tag}`,
          text: `@${t.tag} etiket`,
          icon: Tag,
          hint: <span className="text-xs text-zinc-400">{t.open} açık</span>,
          run: go(tagHref(t.tag)),
        }),
      ),
      ...(templates ?? []).map(
        (t): Item => ({
          id: `template-${t.id}`,
          group: 'Şablonlar',
          label: t.name,
          text: `${t.name} ${t.title} şablon`,
          icon: LayoutTemplate,
          hint: <span className="text-xs text-zinc-400">bugüne ekle</span>,
          run: () => addFromTemplate(t.id, today),
        }),
      ),
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, templates, tags, theme, today])

  const items: Item[] = useMemo(() => {
    const terms = searchTerms(q)
    if (terms.length === 0) return commands
    const matches = (s: string) => {
      const f = fold(s)
      return terms.every((t) => f.includes(t))
    }
    const out = commands.filter((c) => matches(c.text ?? String(c.label)))

    // A date on its own ("yarın", "15 ocak", "cuma") opens that day.
    const parsed = parseQuickAdd(q, projects ?? [], parseKey(today)!, undefined, templates ?? [])
    if (parsed.date && !parsed.title.trim() && !parsed.template) {
      out.unshift({
        id: 'date',
        group: 'Git',
        label: `${formatShortDate(parseKey(parsed.date.key)!)} gününe git`,
        icon: CalendarDays,
        run: go(`/gun/${parsed.date.key}`),
      })
    }

    for (const t of found?.tasks.slice(0, 6) ?? []) {
      out.push({
        id: `task-${t.id}`,
        group: 'Görevler',
        label: (
          <span className="flex min-w-0 items-center gap-2">
            <span className={cn('size-1.5 shrink-0 rounded-full', STATUS_DOT[t.status])} title={STATUS_LABEL[t.status]} />
            <span className={cn('truncate', t.status === 'done' && 'text-zinc-400 line-through')}>{t.title}</span>
            {t.matched_steps?.[0] && <span className="truncate text-xs text-zinc-400">{t.matched_steps[0]}</span>}
          </span>
        ),
        text: '',
        icon: FileText,
        hint: (
          <span className="text-xs text-zinc-400">
            {t.plan_date ? formatShortDate(parseKey(t.plan_date)!) : 'Sonra'}
          </span>
        ),
        run: go(taskHref(t)),
      })
    }
    for (const n of found?.notes.slice(0, 3) ?? []) {
      out.push({
        id: `note-${n.date}`,
        group: 'Notlar',
        label: <span className="truncate">{n.body.split('\n')[0]}</span>,
        icon: NotebookPen,
        hint: <span className="text-xs text-zinc-400">{formatShortDate(parseKey(n.date)!)}</span>,
        run: go(`/gun/${n.date}#gunun-notu`),
      })
    }

    for (const m of found?.memos.slice(0, 3) ?? []) {
      out.push({
        id: `memo-${m.id}`,
        group: 'Notlar',
        label: <span className="truncate">{plainText(m.body.split('\n')[0])}</span>,
        icon: NotebookPen,
        hint: <span className="text-xs text-zinc-400">{formatShortDate(parseKey(m.date)!)}</span>,
        run: go(`/notlar/liste?not=${m.id}`),
      })
    }

    // The query as a new task, read like quick add ("Toplantı yarın 14:00 #proje").
    if (parsed.template) {
      const tpl = parsed.template
      const day = parsed.date?.key ?? today
      const extra = [
        parsed.date ? parsed.date.label : 'bugün',
        parsed.time,
        parsed.estimate?.label,
        parsed.project && `#${parsed.project.name}`,
        parsed.priority && `!${parsed.priority.label}`,
        ...parsed.tags.map((t) => `@${t}`),
      ].filter(Boolean)
      out.push({
        id: 'add-template',
        group: 'Ekle',
        label: (
          <span className="truncate">
            Şablondan ekle: <b className="font-medium">{templateTitle(tpl, parsed.title)}</b>
          </span>
        ),
        icon: LayoutTemplate,
        hint: <span className="text-xs text-zinc-400">{extra.join(' · ')}</span>,
        run: () =>
          addFromTemplate(tpl.id, day, {
            title: templateTitle(tpl, parsed.title),
            ...(parsed.project && { project_id: parsed.project.id }),
            ...(parsed.priority && { priority: parsed.priority.value }),
            ...(parsed.time && { plan_time: parsed.time }),
            ...(parsed.estimate && { estimate_minutes: parsed.estimate.minutes }),
            tags: parsed.tags,
          }),
      })
    } else if (parsed.title.trim()) {
      const day = parsed.date?.key ?? today
      const extra = [
        parsed.date ? parsed.date.label : 'bugün',
        parsed.time,
        parsed.estimate?.label,
        parsed.project && `#${parsed.project.name}`,
        parsed.priority && `!${parsed.priority.label}`,
        ...parsed.tags.map((t) => `@${t}`),
      ].filter(Boolean)
      out.push({
        id: 'add',
        group: 'Ekle',
        label: (
          <span className="truncate">
            Görev ekle: <b className="font-medium">{parsed.title.trim()}</b>
          </span>
        ),
        icon: CalendarPlus,
        hint: <span className="text-xs text-zinc-400">{extra.join(' · ')}</span>,
        run: () => {
          closeOverlay()
          // The palette is closed by now: wait on the promise (see addFromTemplate). Quick add
          // mutations show their own errors.
          create
            .mutateAsync({
              title: parsed.title.trim(),
              plan_date: day,
              project_id: parsed.project?.id ?? null,
              priority: parsed.priority?.value,
              plan_time: parsed.time ?? null,
              estimate_minutes: parsed.estimate?.minutes ?? null,
              tags: parsed.tags,
            })
            .then(
              (t) => {
                toast({ message: `Görev eklendi: ${formatShortDate(parseKey(day)!)}` })
                navigate(taskHref(t))
              },
              (e: Error) => toast({ message: `Görev eklenemedi: ${e.message}` }),
            )
        },
      })
    }
    out.push({
      id: 'search',
      group: 'Ekle',
      label: (
        <span className="truncate">
          “{q.trim()}” için tüm sonuçlar
        </span>
      ),
      icon: Search,
      run: go(`/ara?q=${encodeURIComponent(q.trim())}`),
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, commands, found, projects, templates, today])

  useEffect(() => setActive(0), [q])
  const current = Math.min(active, items.length - 1)
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault()
      setActive((current + 1) % items.length)
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault()
      setActive((current - 1 + items.length) % items.length)
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      items[current]?.run()
    }
  }

  let lastGroup = ''
  return (
    <Overlay label="Komut paleti">
      <div className="flex items-center gap-3 border-b border-zinc-200/80 px-4">
        <Search className="size-[18px] shrink-0 text-zinc-400" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Ara, bir sayfaya git ya da görev ekle…"
          aria-label="Komut ya da arama"
          aria-controls="palette-list"
          aria-activedescendant={items[current] ? `palette-${items[current].id}` : undefined}
          className="h-13 min-w-0 flex-1 bg-transparent text-[15px] text-zinc-900 outline-none placeholder:text-zinc-400"
        />
        <Kbd>Esc</Kbd>
      </div>
      <div ref={listRef} id="palette-list" role="listbox" className="max-h-[min(26rem,60vh)] overflow-y-auto p-1.5">
        {items.map((it, i) => {
          const header = it.group !== lastGroup ? it.group : null
          lastGroup = it.group
          const Icon = it.icon
          return (
            <div key={it.id}>
              {header && (
                <div className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  {header}
                </div>
              )}
              <div
                id={`palette-${it.id}`}
                role="option"
                aria-selected={i === current}
                data-index={i}
                onMouseMove={() => i !== current && setActive(i)}
                onClick={() => it.run()}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-zinc-700',
                  i === current && 'bg-zinc-100 text-zinc-900',
                )}
              >
                <Icon
                  className="size-4 shrink-0 text-zinc-400"
                  style={it.iconColor ? { color: it.iconColor } : undefined}
                />
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.hint}
                {i === current && <CornerDownLeft className="size-3.5 shrink-0 text-zinc-400" />}
              </div>
            </div>
          )
        })}
      </div>
      <div className="flex items-center gap-4 border-t border-zinc-200/80 bg-zinc-50 px-4 py-2 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> seç
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>↵</Kbd> aç
        </span>
        <span className="ml-auto hidden sm:inline">Tarih yazın (“yarın”, “15 ocak”) ya da “Toplantı cuma 14:00 #proje”</span>
      </div>
    </Overlay>
  )
}

const SHORTCUTS: { title: string; keys: [ReactNode, string][] }[] = [
  {
    title: 'Her yerde',
    keys: [
      [<Kbd key="k">⌘K</Kbd>, 'Komut paleti: ara, sayfaya git, görev ekle'],
      [<Kbd key="s">/</Kbd>, 'Komut paleti (yazı alanı dışında)'],
      [<Kbd key="q">?</Kbd>, 'Bu liste'],
    ],
  },
  {
    title: 'Gün sayfası',
    keys: [
      [<><Kbd>←</Kbd> <Kbd>→</Kbd></>, 'Önceki / sonraki gün'],
      [<Kbd key="t">T</Kbd>, 'Bugüne git'],
      [<Kbd key="n">N</Kbd>, 'Yeni görev kutusu'],
      [<><Kbd>J</Kbd> <Kbd>K</Kbd></>, 'Görevler arasında aşağı / yukarı'],
      [<><Kbd>↵</Kbd> <Kbd>O</Kbd></>, 'Seçili görevi aç / kapat'],
      [<><Kbd>X</Kbd> <Kbd>Boşluk</Kbd></>, 'Tamamla / geri al'],
      [<Kbd key="a">A</Kbd>, 'Sonraki adım (Onayla → Başla → Tamamla)'],
      [<Kbd key="y">Y</Kbd>, 'Yarına (sonraki güne) taşı'],
      [<Kbd key="l">S</Kbd>, 'Sonraya bırak (tarihsiz)'],
      [<><Kbd>1</Kbd> <Kbd>2</Kbd> <Kbd>3</Kbd> <Kbd>0</Kbd></>, 'Öncelik: düşük / orta / yüksek / yok'],
      [<Kbd key="d">Del</Kbd>, 'Sil (çöp kutusuna)'],
      [<Kbd key="e">Esc</Kbd>, 'Seçimi bırak'],
      [<><Kbd>⌘</Kbd> + tık</>, 'Toplu seçim (Shift + tık aralık)'],
    ],
  },
  {
    title: 'Takvim',
    keys: [
      [<><Kbd>←</Kbd> <Kbd>→</Kbd></>, 'Önceki / sonraki ay ya da hafta'],
      [<><Kbd>A</Kbd> <Kbd>H</Kbd></>, 'Ay / hafta görünümü'],
      [<Kbd key="n">N</Kbd>, 'Bugüne hızlı ekleme'],
      [<Kbd key="t">T</Kbd>, 'Bugüne dön'],
    ],
  },
]

function ShortcutsHelp() {
  return (
    <Overlay label="Klavye kısayolları" wide>
      <div className="flex items-center gap-2 border-b border-zinc-200/80 px-5 py-4">
        <Keyboard className="size-4 text-zinc-400" />
        <h2 className="text-base font-semibold text-zinc-900">Klavye kısayolları</h2>
        <span className="ml-auto">
          <Kbd>Esc</Kbd>
        </span>
      </div>
      <div className="grid max-h-[70vh] gap-x-8 gap-y-6 overflow-y-auto p-5 sm:grid-cols-2">
        {SHORTCUTS.map((g) => (
          <section key={g.title} className={g.keys.length > 6 ? 'sm:row-span-2' : undefined}>
            <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">{g.title}</h3>
            <dl className="space-y-1.5">
              {g.keys.map(([k, label], i) => (
                <div key={i} className="flex items-baseline gap-3 text-[13px]">
                  <dt className="w-24 shrink-0 text-zinc-500">{k}</dt>
                  <dd className="text-zinc-700">{label}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="border-t border-zinc-200/80 bg-zinc-50 px-5 py-2.5 text-[11px] text-zinc-400">
        Kısayollar bir yazı alanındayken çalışmaz. Windows/Linux'ta ⌘ yerine Ctrl.
      </p>
    </Overlay>
  )
}
