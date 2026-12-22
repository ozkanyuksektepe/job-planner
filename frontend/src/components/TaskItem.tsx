import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  BookmarkPlus,
  CalendarArrowUp,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Flag,
  History,
  Hourglass,
  CalendarOff,
  ListChecks,
  Repeat2,
  Trash2,
  X,
} from 'lucide-react'
import type { RepeatRule, Task, TaskPatch, TaskStatus } from '../lib/api'
import RepeatField from './RepeatField'
import TagInput from './TagInput'
import { tagHref } from '../lib/tags'
import { snippet } from '../lib/search'
import { plainText } from '../lib/markdown'
import MarkdownField from './MarkdownField'
import Highlight from './Highlight'
import StatusMenu from './StatusMenu'
import { SelectBox, useSelection } from './Selection'
import { useTaskCursor } from './TaskCursor'
import { isTypingTarget } from '../lib/palette'
import SubtaskList from './SubtaskList'
import {
  useDeleteTaskWithUndo,
  useProjects,
  useSetRepeat,
  useTemplateFromTask,
  useUpdateTask,
  useUpdateWithUndo,
} from '../lib/hooks'
import { useNavigate } from 'react-router-dom'
import { addDays, formatShortDate, parseKey, toKey, todayKey } from '../lib/dates'
import {
  NEXT_STEP,
  POSTPONE_SHOW,
  POSTPONE_WARN,
  PRIORITY_BAR,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  STATUS_LABEL,
  STATUS_ORDER,
  isClosed,
  describeRule,
  ruleOf,
} from '../lib/tasks'
import { toast } from '../lib/toast'
import { ESTIMATES, formatDuration } from '../lib/time'
import { Button, cn, fieldClass, labelClass, textareaClass } from './ui'

/** Where the list is shown; decides which details are redundant. */
export type TaskContext = 'day' | 'later' | 'project' | 'approval' | 'search'

type Props = {
  task: Task
  context: TaskContext
  expanded: boolean
  onToggle: () => void
  /** Search terms to highlight in the title and description. */
  highlight?: string[]
  /** Set by SortableTaskItem when the list can be reordered by dragging. */
  sortable?: {
    ref: (el: HTMLElement | null) => void
    style: CSSProperties
    handle: ReactNode
    dragging: boolean
  }
}

export default function TaskItem({ task, context, expanded, onToggle, sortable, highlight }: Props) {
  const update = useUpdateTask()
  const save = (patch: TaskPatch) => update.mutate({ id: task.id, patch })
  // Changes that take a task out of view (done, cancelled, moved) offer an undo.
  const updateWithUndo = useUpdateWithUndo()
  const saveUndo = (patch: TaskPatch, message: string) => updateWithUndo([task], patch, message)
  const setStatus = (status: TaskStatus) =>
    status === 'done'
      ? saveUndo({ status }, 'Görev tamamlandı')
      : status === 'cancelled'
        ? saveUndo({ status }, 'Görev iptal edildi')
        : status === 'approved' && task.status === 'draft'
          ? saveUndo({ status }, 'Görev onaylandı')
          : save({ status })
  const { data: projects } = useProjects()
  const project = task.project_id != null ? projects?.find((p) => p.id === task.project_id) : undefined

  const [menuOpen, setMenuOpen] = useState(false)
  // Selection mode: a checkbox in place of the circle, and a click on the row picks it.
  const sel = useSelection()
  const selecting = !!sel?.active
  const selected = !!sel?.has(task.id)
  const closed = isClosed(task.status)
  const next = NEXT_STEP[task.status]
  const overdue = !closed && task.plan_date != null && task.plan_date < todayKey()
  const showDate = context !== 'day' && context !== 'later'
  const showProject = context !== 'project' && project
  const timeShown = task.plan_date != null && task.plan_time != null
  const postponedShown = !isClosed(task.status) && task.postpone_count >= POSTPONE_SHOW

  // Keyboard cursor (J/K): the row it is on answers the task keys.
  const cursor = useTaskCursor()
  const active = cursor?.active === task.id
  const remove = useDeleteTaskWithUndo()
  const rowRef = useRef<HTMLLIElement | null>(null)
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {})
  keysRef.current = (e) => {
    const today = todayKey()
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    const act = (fn: () => void) => {
      e.preventDefault()
      fn()
    }
    switch (key) {
      case 'Enter':
      case 'o':
        return act(onToggle)
      case 'x':
      case ' ':
        return act(() => !selecting && setStatus(task.status === 'done' ? 'approved' : 'done'))
      case 'a':
        return next && act(() => setStatus(next.to))
      case 'y': {
        const from = task.plan_date && task.plan_date >= today ? task.plan_date : today
        const to = task.plan_date == null ? today : toKey(addDays(parseKey(from)!, 1))
        return act(() =>
          saveUndo({ plan_date: to }, `${task.plan_date == null ? 'Planlandı' : 'Taşındı'}: ${formatShortDate(parseKey(to)!)}`),
        )
      }
      case 's':
        return task.plan_date != null && act(() => saveUndo({ plan_date: null }, 'Sonraya bırakıldı'))
      case '0':
      case '1':
      case '2':
      case '3':
        return act(() => save({ priority: Number(key) }))
      case 'Delete':
      case 'Backspace':
        return act(() => remove(task))
    }
  }
  useEffect(() => {
    if (!active) return
    rowRef.current?.scrollIntoView({ block: 'nearest' })
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      keysRef.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  return (
    <li
      ref={(el) => {
        rowRef.current = el
        sortable?.ref(el)
      }}
      data-task-row={task.id}
      style={sortable?.style}
      className={cn(
        // rows round their own corners so the card needs no overflow clipping (dragged rows can lift out)
        'group/task relative transition-colors first:rounded-t-xl last:rounded-b-xl',
        menuOpen && 'z-20',
        selected ? 'bg-accent-50' : expanded && !selecting ? 'bg-zinc-50/70' : 'bg-white hover:bg-zinc-50/80',
        sortable?.dragging && 'z-10 rounded-xl shadow-pop ring-1 ring-zinc-200',
        active && 'z-[1] ring-2 ring-accent-400/70 ring-inset',
      )}
    >
      {!closed && PRIORITY_BAR[task.priority] && (
        <span
          aria-hidden
          className={cn('absolute inset-y-2.5 left-0 w-[3px] rounded-r-full', PRIORITY_BAR[task.priority])}
        />
      )}
      <div className={cn('flex items-start gap-3 py-3 pr-3', sortable ? 'pl-7' : 'pl-4')}>
        {!selecting && sortable?.handle}

        {selecting ? (
          <SelectBox checked={selected} onToggle={(range) => sel!.toggle(task.id, range)} />
        ) : (
        <button
          onClick={() => setStatus(task.status === 'done' ? 'approved' : 'done')}
          className={cn(
            'mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors',
            task.status === 'done'
              ? 'border-emerald-500 bg-emerald-500 text-on-color'
              : task.status === 'cancelled'
                ? 'border-zinc-200 bg-zinc-100 text-zinc-400'
                : 'border-zinc-300 text-transparent hover:border-emerald-500 hover:text-emerald-500',
          )}
          aria-label={task.status === 'done' ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle'}
          title={task.status === 'done' ? 'Geri al' : 'Tamamla'}
        >
          {task.status === 'cancelled' ? (
            <X className="size-2.5" strokeWidth={3.5} />
          ) : (
            <Check className="size-2.5" strokeWidth={3.5} />
          )}
        </button>
        )}

        <button
          onClick={(e) => {
            cursor?.setActive(task.id)
            // ⌘/Ctrl-click (or any click while selecting) picks the task; Shift picks a range.
            if (sel && (selecting || e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              sel.toggle(task.id, e.shiftKey)
            } else onToggle()
          }}
          className="min-w-0 flex-1 text-left"
          aria-expanded={selecting ? undefined : expanded}
        >
          <span
            className={cn(
              'block text-sm leading-5 break-words',
              closed ? 'text-zinc-400 line-through decoration-zinc-300' : 'text-zinc-900',
            )}
          >
            {highlight ? <Highlight text={task.title} terms={highlight} /> : task.title}
          </span>
          {task.description && !expanded && (
            <span className="mt-0.5 block truncate text-[13px] text-zinc-500">
              {highlight ? (
                <Highlight text={snippet(task.description, highlight, 60)} terms={highlight} />
              ) : (
                plainText(task.description)
              )}
            </span>
          )}

          {(task.priority > 0 ||
            showDate ||
            showProject ||
            task.repeat ||
            task.tags.length > 0 ||
            task.subtasks_total > 0 ||
            timeShown ||
            postponedShown ||
            task.estimate_minutes) && (
            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
              {timeShown && (
                <span className="inline-flex items-center gap-1 font-medium text-zinc-700 tabular-nums">
                  <Clock className="size-3 text-zinc-400" />
                  {task.plan_time}
                </span>
              )}
              {task.estimate_minutes != null && (
                <span className="inline-flex items-center gap-1 tabular-nums" title="Tahmini süre">
                  <Hourglass className="size-3" />
                  {formatDuration(task.estimate_minutes)}
                </span>
              )}
              {postponedShown && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 tabular-nums',
                    task.postpone_count >= POSTPONE_WARN && 'font-medium text-amber-600',
                  )}
                  title={
                    task.postpone_count >= POSTPONE_WARN
                      ? 'Sık erteleniyor: bölmeyi ya da bırakmayı düşünün'
                      : 'Başka güne ya da Sonraya taşınma sayısı'
                  }
                >
                  <History className="size-3" />
                  {task.postpone_count} kez ertelendi
                </span>
              )}
              {task.priority > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Flag className={cn('size-3 fill-current', PRIORITY_COLOR[task.priority])} />
                  {PRIORITY_LABEL[task.priority]}
                </span>
              )}
              {task.subtasks_total > 0 && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 tabular-nums',
                    task.subtasks_done === task.subtasks_total && 'text-emerald-600',
                  )}
                  title={`${task.subtasks_done} / ${task.subtasks_total} alt adım tamamlandı`}
                >
                  <ListChecks className="size-3" />
                  {task.subtasks_done}/{task.subtasks_total}
                </span>
              )}
              {task.repeat && (
                <span className="inline-flex items-center gap-1" title="Tekrarlayan görev">
                  <Repeat2 className="size-3" />
                  {describeRule(ruleOf(task)!, parseKey(task.repeat_start)!)}
                </span>
              )}
              {showDate &&
                (task.plan_date ? (
                  <Link
                    to={`/gun/${task.plan_date}`}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                      'inline-flex items-center gap-1 hover:text-zinc-900 hover:underline',
                      overdue && 'font-medium text-rose-600',
                    )}
                    title={overdue ? 'Tarihi geçmiş' : 'Güne git'}
                  >
                    <CalendarDays className="size-3" />
                    {formatShortDate(parseKey(task.plan_date)!)}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 text-zinc-400">
                    <CalendarDays className="size-3" />
                    Tarihsiz
                  </span>
                ))}
              {showProject && (
                <Link
                  to={`/projeler/${project.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 hover:text-zinc-900 hover:underline"
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: project.color }} />
                  {project.name}
                </Link>
              )}
              {task.tags.map((t) => (
                <Link
                  key={t}
                  to={tagHref(t)}
                  onClick={(e) => e.stopPropagation()}
                  className="rounded bg-zinc-100 px-1.5 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900"
                >
                  @{t}
                </Link>
              ))}
            </span>
          )}
        </button>

        <div className={cn('flex shrink-0 items-center gap-1', selecting && 'invisible')}>
          {next && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setStatus(next.to)}
              className="opacity-0 group-hover/task:opacity-100 focus-visible:opacity-100"
            >
              {next.label}
            </Button>
          )}
          <div className="hidden w-[8.5rem] justify-end sm:flex">
            <StatusMenu status={task.status} onChange={setStatus} onOpenChange={setMenuOpen} />
          </div>
          <button
            onClick={onToggle}
            className="rounded-md p-1 text-zinc-300 hover:bg-zinc-100 hover:text-zinc-600"
            aria-label={expanded ? 'Kapat' : 'Düzenle'}
          >
            <ChevronDown className={cn('size-4 transition-transform', expanded && 'rotate-180')} />
          </button>
        </div>
      </div>

      {expanded && !selecting && <TaskEditor key={task.id} task={task} save={save} saveUndo={saveUndo} onClose={onToggle} />}
    </li>
  )
}

function TaskEditor({
  task,
  save,
  saveUndo,
  onClose,
}: {
  task: Task
  save: (p: TaskPatch) => void
  saveUndo: (p: TaskPatch, message: string) => void
  onClose: () => void
}) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const del = useDeleteTaskWithUndo()
  const setRepeat = useSetRepeat()
  const toTemplate = useTemplateFromTask()
  const navigate = useNavigate()
  const { data: projects } = useProjects()
  // Archived projects are offered only if the task is already in one.
  const projectOptions = projects?.filter((p) => !p.archived || p.id === task.project_id) ?? []

  const commitTitle = () => {
    const t = title.trim()
    if (!t) setTitle(task.title)
    else if (t !== task.title) save({ title: t })
  }

  // Description autosaves shortly after typing stops (and on blur), so text is not lost.
  const lastSaved = useRef(task.description)
  const commitDescription = () => {
    if (description !== lastSaved.current) {
      lastSaved.current = description
      save({ description })
    }
  }
  const commitRef = useRef(commitDescription)
  commitRef.current = commitDescription
  useEffect(() => {
    const t = setTimeout(() => commitRef.current(), 800)
    return () => clearTimeout(t)
  }, [description])
  // Save pending text when the editor closes.
  useEffect(() => () => commitRef.current(), [])

  const changeRepeat = (rule: RepeatRule | null) => {
    const wasRepeating = task.repeat != null
    setRepeat.mutate(
      { id: task.id, rule },
      {
        onSuccess: () =>
          toast({
            message: rule
              ? `${wasRepeating ? 'Tekrar değişti' : 'Tekrarlayan görev oldu'}: ${describeRule(rule, parseKey(task.plan_date)!).toLocaleLowerCase('tr-TR')}`
              : 'Tekrar durduruldu',
          }),
        onError: (e) => toast({ message: `Tekrar ayarlanamadı: ${e.message}` }),
      },
    )
  }

  const today = todayKey()
  const move =
    task.plan_date == null
      ? { to: today, label: 'Bugüne planla', done: 'Bugüne planlandı' }
      : task.plan_date === today
        ? { to: toKey(addDays(parseKey(today)!, 1)), label: 'Yarına taşı', done: 'Yarına taşındı' }
        : { to: toKey(addDays(parseKey(task.plan_date)!, 1)), label: 'Sonraki güne taşı', done: 'Sonraki güne taşındı' }

  return (
    <div
      className="space-y-4 pr-4 pb-4 pl-[46px]"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          ;(document.activeElement as HTMLElement | null)?.blur()
          onClose()
        }
      }}
    >
      <div className="grid gap-3">
        <div>
          <label className={labelClass} htmlFor={`title-${task.id}`}>
            Başlık
          </label>
          <input
            id={`title-${task.id}`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            maxLength={500}
            className={fieldClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor={`desc-${task.id}`}>
            Açıklama
          </label>
          <MarkdownField
            id={`desc-${task.id}`}
            value={description}
            onChange={setDescription}
            onCommit={commitDescription}
            rows={3}
            placeholder="Detaylar, notlar, bağlantılar… (Markdown: **kalın**, - liste, - [ ] yapılacak)"
            className={textareaClass}
            viewClassName="rounded-lg border border-transparent px-3 py-2 hover:border-zinc-200"
          />
        </div>
        <SubtaskList taskId={task.id} />
        <div>
          <label className={labelClass} htmlFor={`tags-${task.id}`}>
            Etiketler
          </label>
          <TagInput id={`tags-${task.id}`} value={task.tags} onChange={(tags) => save({ tags })} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <div>
          <label className={labelClass} htmlFor={`status-${task.id}`}>
            Durum
          </label>
          <select
            id={`status-${task.id}`}
            value={task.status}
            onChange={(e) => save({ status: e.target.value as TaskStatus })}
            className={fieldClass}
          >
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor={`prio-${task.id}`}>
            Öncelik
          </label>
          <select
            id={`prio-${task.id}`}
            value={task.priority}
            onChange={(e) => save({ priority: Number(e.target.value) })}
            className={fieldClass}
          >
            {PRIORITY_LABEL.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor={`project-${task.id}`}>
            Proje
          </label>
          <select
            id={`project-${task.id}`}
            value={task.project_id ?? ''}
            onChange={(e) => save({ project_id: e.target.value ? Number(e.target.value) : null })}
            className={fieldClass}
          >
            <option value="">Projesiz</option>
            {projectOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.archived ? ' (arşivde)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor={`date-${task.id}`}>
            Tarih
          </label>
          <div className="relative">
            <input
              id={`date-${task.id}`}
              type="date"
              value={task.plan_date ?? ''}
              onChange={(e) => parseKey(e.target.value) && save({ plan_date: e.target.value })}
              className={cn(fieldClass, task.plan_date && 'pr-8')}
            />
            {task.plan_date && (
              <button
                onClick={() => save({ plan_date: null })}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                title="Tarihi kaldır"
                aria-label="Tarihi kaldır"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
        <div>
          <label className={labelClass} htmlFor={`time-${task.id}`}>
            Saat
          </label>
          <div className="relative">
            <TimeInput
              id={`time-${task.id}`}
              value={task.plan_time}
              disabled={!task.plan_date}
              onSave={(v) => save({ plan_time: v })}
              className={cn(fieldClass, task.plan_time && 'pr-8', !task.plan_date && 'opacity-50')}
            />
            {task.plan_time && task.plan_date && (
              <button
                onClick={() => save({ plan_time: null })}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                title="Saati kaldır"
                aria-label="Saati kaldır"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
        <div>
          <label className={labelClass} htmlFor={`estimate-${task.id}`}>
            Süre
          </label>
          <select
            id={`estimate-${task.id}`}
            value={task.estimate_minutes ?? ''}
            onChange={(e) => save({ estimate_minutes: e.target.value ? Number(e.target.value) : null })}
            className={fieldClass}
          >
            <option value="">Yok</option>
            {/* keep an unusual value (typed in quick add) selectable */}
            {[...new Set([...ESTIMATES, ...(task.estimate_minutes ? [task.estimate_minutes] : [])])]
              .sort((a, b) => a - b)
              .map((m) => (
                <option key={m} value={m}>
                  {formatDuration(m)}
                </option>
              ))}
          </select>
        </div>
        <RepeatField task={task} onChange={(repeat) => changeRepeat(repeat)} pending={setRepeat.isPending} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" icon={CalendarArrowUp} onClick={() => saveUndo({ plan_date: move.to }, move.done)}>
          {move.label}
        </Button>
        {task.plan_date != null && !task.repeat && (
          <Button
            size="sm"
            icon={CalendarOff}
            onClick={() => saveUndo({ plan_date: null }, 'Sonraya bırakıldı')}
            title="Tarihi kaldırır; görev Sonra listesine geçer"
          >
            Sonraya bırak
          </Button>
        )}
        {task.status !== 'cancelled' && (
          <Button size="sm" icon={X} onClick={() => saveUndo({ status: 'cancelled' }, 'Görev iptal edildi')}>
            İptal et
          </Button>
        )}

        <Button
          size="sm"
          icon={BookmarkPlus}
          disabled={toTemplate.isPending}
          title="Bu görevi alt adımlarıyla şablon yapar; Şablonlar sayfasından ya da hızlı eklemede +ad ile eklenir"
          onClick={() =>
            toTemplate.mutate(
              { task, title: title.trim() || task.title, description },
              {
                onSuccess: (t) =>
                  toast({
                    message: `Şablon kaydedildi: ${t.name}`,
                    action: { label: 'Şablonlar', onClick: () => navigate('/sablonlar') },
                  }),
              },
            )
          }
        >
          Şablon olarak kaydet
        </Button>

        <div className="ml-auto flex items-center gap-1.5">
          <Button
            size="sm"
            variant="danger-ghost"
            icon={Trash2}
            onClick={() => {
              lastSaved.current = description // nothing to save for a deleted task
              del(task)
            }}
          >
            Sil
          </Button>
          <Button size="sm" variant="primary" onClick={onClose}>
            Kapat
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * A time field that saves only a whole time (or an emptied field when it loses focus):
 * while the hours are typed the browser reports an empty value, which must not clear the task's time.
 */
function TimeInput({
  id,
  value,
  disabled,
  onSave,
  className,
}: {
  id: string
  value: string | null
  disabled: boolean
  onSave: (v: string | null) => void
  className: string
}) {
  const [draft, setDraft] = useState(value ?? '')
  const [prev, setPrev] = useState(value)
  if (prev !== value) {
    setPrev(value)
    setDraft(value ?? '')
  }
  return (
    <input
      id={id}
      type="time"
      value={draft}
      disabled={disabled}
      title={disabled ? 'Önce bir tarih seçin' : undefined}
      onChange={(e) => {
        setDraft(e.target.value)
        if (e.target.value && e.target.value !== value) onSave(e.target.value)
      }}
      onBlur={(e) => {
        if (!e.target.value && value && !e.target.validity.badInput) onSave(null)
      }}
      className={className}
    />
  )
}
