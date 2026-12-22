import { useMemo, useState, type ReactNode } from 'react'
import { CalendarDays, Clock, Flag, Hourglass, LayoutTemplate, Plus, Tag, X } from 'lucide-react'
import { useApplyTemplate, useCreateTask, useProjects, useTags, useTemplates } from '../lib/hooks'
import { parseKey } from '../lib/dates'
import { matchTemplates, parseQuickAdd, startOfToday, templateTitle, type ParseKind } from '../lib/quickParse'
import { PRIORITY_COLOR } from '../lib/tasks'
import { toast } from '../lib/toast'
import { Button, cn } from './ui'

export const QUICK_ADD_ID = 'quick-add'

type Props = {
  /** Fixed day for new tasks (day page). Omit to show a date picker instead. */
  date?: string
  /** Fixed project for new tasks (project page). Omit to show a project picker instead. */
  projectId?: number
  /** Focus the input on mount (calendar popover). */
  autoFocus?: boolean
  /** Called on Escape instead of just leaving the input. */
  onEscape?: () => void
  /** New tasks have no day unless one is typed (the Sonra page): no date picker. */
  undated?: boolean
  /** Time of new tasks unless one is typed (the day's timeline). */
  time?: string
  /** Called once a task was added. */
  onAdded?: () => void
  /** Tags every new task gets (the tag page). */
  tags?: string[]
}

const pickerClass =
  'h-7 shrink-0 cursor-pointer rounded-md border-0 bg-zinc-100 px-2 text-xs text-zinc-600 outline-none hover:bg-zinc-200/70 focus:ring-2 focus:ring-zinc-900/10'

export default function QuickAdd({ date, projectId, autoFocus, onEscape, undated, time, onAdded, tags: fixedTags }: Props) {
  const [title, setTitle] = useState('')
  const [pickedProject, setPickedProject] = useState<number | null>(null)
  const [pickedDate, setPickedDate] = useState('')
  const [ignored, setIgnored] = useState<ReadonlySet<ParseKind>>(new Set())
  const [focused, setFocused] = useState(false)
  const create = useCreateTask()
  const apply = useApplyTemplate()
  const { data: projects } = useProjects()
  const { data: templates } = useTemplates()
  const { data: knownTags } = useTags()
  const activeProjects = projects?.filter((p) => !p.archived) ?? []

  // Words like "yarın", "#proje", "!yüksek" set the task's fields (see lib/quickParse.ts).
  const parsed = useMemo(
    () => parseQuickAdd(title, projects ?? [], startOfToday(), ignored, templates ?? []),
    [title, projects, ignored, templates],
  )
  // While a "+name" is being typed, templates it could mean.
  const lastWord = /(^|\s)(\+\S*)$/.exec(title)?.[2]
  const suggestions =
    lastWord && templates?.length && !ignored.has('template')
      ? matchTemplates(lastWord.slice(1), templates).slice(0, 6)
      : []
  // One candidate that is already taken (its chip shows) needs no list.
  if (suggestions.length === 1 && parsed.template?.id === suggestions[0].id) suggestions.length = 0
  const completeTemplate = (name: string) =>
    setTitle(title.slice(0, title.length - lastWord!.length) + '+' + name.toLocaleLowerCase('tr-TR').replace(/\s+/g, '') + ' ')
  const ignore = (k: ParseKind) => setIgnored((cur) => new Set(cur).add(k))

  // While a "@name" is being typed, tags already in use that it could mean.
  const lastTag = /(^|\s)(@\S*)$/.exec(title)?.[2]
  const tagQuery = lastTag?.slice(1).toLocaleLowerCase('tr-TR')
  const tagSuggestions =
    tagQuery !== undefined && !ignored.has('tags')
      ? (knownTags ?? []).filter((k) => k.tag.startsWith(tagQuery) && k.tag !== tagQuery).slice(0, 8)
      : []
  const completeTag = (tag: string) => setTitle(title.slice(0, title.length - lastTag!.length) + '@' + tag + ' ')

  const submit = () => {
    const raw = title.trim()
    if (!raw) return
    const t = parsed.title.trim() || raw
    const planDate = parsed.date?.key ?? date ?? (parseKey(pickedDate) ? pickedDate : null)
    // Clear right away so the next task can be typed while this one saves;
    // put the text back if saving fails and nothing new was typed.
    setTitle('')
    setIgnored(new Set())
    const added = () => {
      // A typed date can send the task away from the page it was typed on.
      if ((date || undated) && parsed.date && parsed.date.key !== date)
        toast({ message: `Görev eklendi: ${parsed.date.label}` })
      onAdded?.()
    }
    if (parsed.template) {
      // The template fills in what was not typed; the rest of the text is added to its title.
      const project = parsed.project?.id ?? projectId ?? pickedProject
      apply.mutate(
        {
          id: parsed.template.id,
          input: {
            plan_date: planDate,
            title: templateTitle(parsed.template, parsed.title),
            ...(project != null && { project_id: project }),
            ...(parsed.priority && { priority: parsed.priority.value }),
            ...((parsed.time ?? time) && { plan_time: parsed.time ?? time }),
            ...(parsed.estimate && { estimate_minutes: parsed.estimate.minutes }),
            tags: [...(fixedTags ?? []), ...parsed.tags],
          },
        },
        { onSuccess: added, onError: () => setTitle((cur) => cur || raw) },
      )
      return
    }
    create.mutate(
      {
        title: t,
        plan_date: planDate,
        project_id: parsed.project?.id ?? projectId ?? pickedProject,
        priority: parsed.priority?.value ?? 0,
        plan_time: parsed.time ?? time ?? null,
        estimate_minutes: parsed.estimate?.minutes ?? null,
        tags: [...new Set([...(fixedTags ?? []), ...parsed.tags])],
      },
      {
        onSuccess: added,
        onError: () => setTitle((cur) => cur || raw),
      },
    )
  }

  const chips = [
    parsed.template && (
      <Chip key="template" icon={<LayoutTemplate className="size-3" />} onRemove={() => ignore('template')}>
        Şablon: {parsed.template.name}
      </Chip>
    ),
    parsed.tags.length > 0 && (
      <Chip key="tags" icon={<Tag className="size-3" />} onRemove={() => ignore('tags')}>
        {parsed.tags.map((t) => '@' + t).join(' ')}
      </Chip>
    ),
    parsed.date && (
      <Chip key="date" icon={<CalendarDays className="size-3" />} onRemove={() => ignore('date')}>
        {parsed.date.label}
      </Chip>
    ),
    parsed.project && (
      <Chip
        key="project"
        icon={<span className="size-2 rounded-full" style={{ backgroundColor: parsed.project.color }} />}
        onRemove={() => ignore('project')}
      >
        {parsed.project.name}
      </Chip>
    ),
    parsed.priority && (
      <Chip
        key="priority"
        icon={<Flag className={cn('size-3 fill-current', PRIORITY_COLOR[parsed.priority.value])} />}
        onRemove={() => ignore('priority')}
      >
        {parsed.priority.label}
      </Chip>
    ),
    parsed.time && (
      <Chip key="time" icon={<Clock className="size-3" />} onRemove={() => ignore('time')}>
        {parsed.time}
      </Chip>
    ),
    parsed.estimate && (
      <Chip key="estimate" icon={<Hourglass className="size-3" />} onRemove={() => ignore('estimate')}>
        {parsed.estimate.label}
      </Chip>
    ),
  ].filter(Boolean)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="rounded-xl border border-zinc-200/80 bg-white py-2 pr-2 pl-3.5 shadow-card transition focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-900/5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Plus className="size-4 shrink-0 text-zinc-400" />
        <input
          id={onEscape ? undefined : QUICK_ADD_ID}
          autoFocus={autoFocus}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            if (!e.target.value.trim()) setIgnored(new Set())
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              if (onEscape) onEscape()
              else e.currentTarget.blur()
            }
          }}
          placeholder="Yeni görev ekle…"
          maxLength={500}
          autoComplete="off"
          aria-label="Yeni görev"
          aria-invalid={create.isError || undefined}
          className="h-7 min-w-40 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
        />

        {projectId === undefined && activeProjects.length > 0 && (
          <select
            value={pickedProject ?? ''}
            onChange={(e) => setPickedProject(e.target.value ? Number(e.target.value) : null)}
            className={pickerClass}
            aria-label="Proje"
          >
            <option value="">Projesiz</option>
            {activeProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        {date === undefined && !undated && (
          <input
            type="date"
            value={pickedDate}
            onChange={(e) => setPickedDate(e.target.value)}
            className={pickerClass}
            aria-label="Tarih (boş bırakılırsa tarihsiz)"
            title="Boş bırakılırsa tarihsiz"
          />
        )}

        {create.isError && <span className="shrink-0 text-xs text-rose-600">Kaydedilemedi</span>}
        <Button type="submit" variant="primary" size="sm" disabled={!title.trim() || apply.isPending}>
          Ekle
        </Button>
      </div>

      {focused && suggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6" aria-label="Şablonlar">
          <span className="text-xs text-zinc-400">Şablon:</span>
          {suggestions.map((t) => (
            <button
              key={t.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()} // keep focus in the input
              onClick={() => completeTemplate(t.name)}
              className="inline-flex h-6 items-center gap-1.5 rounded-md border border-zinc-200 px-2 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
            >
              <LayoutTemplate className="size-3 text-zinc-400" />
              {t.name}
              {t.subtasks.length > 0 && <span className="text-zinc-400">· {t.subtasks.length} adım</span>}
            </button>
          ))}
        </div>
      )}
      {focused && tagSuggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6" aria-label="Etiketler">
          <span className="text-xs text-zinc-400">Etiket:</span>
          {tagSuggestions.map((k) => (
            <button
              key={k.tag}
              type="button"
              onMouseDown={(e) => e.preventDefault()} // keep focus in the input
              onClick={() => completeTag(k.tag)}
              className="inline-flex h-6 items-center rounded-md border border-zinc-200 px-2 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
            >
              @{k.tag}
            </button>
          ))}
        </div>
      )}
      {chips.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">{chips}</div>
      ) : (
        focused &&
        !title && (
          <p className="mt-1 pl-6 text-xs text-zinc-400">
            İpucu: <Code>yarın</Code>, <Code>cuma</Code>, <Code>15 ocak</Code> tarih; <Code>14:00</Code> saat;{' '}
            <Code>30dk</Code>, <Code>2sa</Code> süre; <Code>#proje</Code> proje; <Code>@telefon</Code> etiket; <Code>!yüksek</Code> öncelik belirler
            {templates?.length ? (
              <>
                ; <Code>+şablon</Code> şablondan ekler
              </>
            ) : null}
            .
          </p>
        )
      )}
    </form>
  )
}

function Chip({ icon, children, onRemove }: { icon: ReactNode; children: ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-zinc-100 pr-1 pl-2 text-xs font-medium text-zinc-700">
      <span className="flex items-center text-zinc-500">{icon}</span>
      {children}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()} // keep focus in the input
        onClick={onRemove}
        className="flex size-4 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
        aria-label="Bunu başlıkta bırak"
        title="Bunu başlıkta bırak"
      >
        <X className="size-3" />
      </button>
    </span>
  )
}

function Code({ children }: { children: ReactNode }) {
  return <span className="rounded bg-zinc-100 px-1 font-medium text-zinc-500">{children}</span>
}
