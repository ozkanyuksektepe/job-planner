import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CalendarArrowUp, CalendarDays, Check, ChevronDown, Flag, Trash2, X } from 'lucide-react'
import type { Task, TaskPatch, TaskStatus } from '../lib/api'
import { snippet } from '../lib/search'
import Highlight from './Highlight'
import { useDeleteTask, useProjects, useUpdateTask } from '../lib/hooks'
import { addDays, formatShortDate, parseKey, toKey, todayKey } from '../lib/dates'
import {
  NEXT_STEP,
  PRIORITY_COLOR,
  PRIORITY_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  STATUS_ORDER,
  isClosed,
} from '../lib/tasks'

/** Where the list is shown; decides which chips are redundant. */
export type TaskContext = 'day' | 'project' | 'approval' | 'search'

type Props = {
  task: Task
  context: TaskContext
  expanded: boolean
  onToggle: () => void
  /** Set by SortableTaskItem when the list can be reordered by dragging. */
  /** Search terms to highlight in the title and description. */
  highlight?: string[]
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
  const { data: projects } = useProjects()
  const project = task.project_id != null ? projects?.find((p) => p.id === task.project_id) : undefined

  const closed = isClosed(task.status)
  const next = NEXT_STEP[task.status]
  const overdue = !closed && task.plan_date != null && task.plan_date < todayKey()
  const showDate = context !== 'day'
  const showProject = context !== 'project' && project

  return (
    <li
      ref={sortable?.ref}
      style={sortable?.style}
      className={`group/task relative rounded-xl border bg-white shadow-sm transition-shadow ${
        expanded ? 'border-indigo-200 shadow-md ring-1 ring-indigo-100' : 'border-slate-200 hover:shadow'
      } ${sortable?.dragging ? 'z-10 shadow-lg ring-2 ring-indigo-200' : ''}`}
    >
      <div className="flex items-start gap-3 px-3 py-2.5">
        {sortable?.handle}
        <button
          onClick={() => save({ status: task.status === 'done' ? 'approved' : 'done' })}
          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
            task.status === 'done'
              ? 'border-emerald-500 bg-emerald-500 text-white'
              : task.status === 'cancelled'
                ? 'border-slate-300 bg-slate-100 text-slate-400'
                : 'border-slate-300 text-transparent hover:border-emerald-400 hover:text-emerald-400'
          }`}
          aria-label={task.status === 'done' ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle'}
          title={task.status === 'done' ? 'Geri al' : 'Tamamla'}
        >
          {task.status === 'cancelled' ? <X className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}
        </button>

        <div className="min-w-0 flex-1">
          <button onClick={onToggle} className="block w-full text-left" aria-expanded={expanded}>
            <span
              className={`block text-sm font-medium break-words ${
                closed ? 'text-slate-400 line-through decoration-slate-300' : 'text-slate-800'
              }`}
            >
              {task.priority > 0 && (
                <Flag
                  className={`mr-1.5 -mt-0.5 inline size-3.5 fill-current ${PRIORITY_COLOR[task.priority]}`}
                  aria-label={`Öncelik: ${PRIORITY_LABEL[task.priority]}`}
                />
              )}
              {highlight ? <Highlight text={task.title} terms={highlight} /> : task.title}
            </span>
            {task.description && !expanded && (
              <span className="mt-0.5 block truncate text-xs text-slate-500">
                {highlight ? (
                  <Highlight text={snippet(task.description, highlight, 60)} terms={highlight} />
                ) : (
                  task.description
                )}
              </span>
            )}
          </button>

          {(showDate || showProject) && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              {showDate &&
                (task.plan_date ? (
                  <Link
                    to={`/gun/${task.plan_date}`}
                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:underline ${
                      overdue ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'
                    }`}
                    title={overdue ? 'Tarihi geçmiş' : 'Güne git'}
                  >
                    <CalendarDays className="size-3" />
                    {formatShortDate(parseKey(task.plan_date)!)}
                  </Link>
                ) : (
                  <span className="rounded bg-slate-50 px-1.5 py-0.5 text-slate-400">Tarihsiz</span>
                ))}
              {showProject && (
                <Link
                  to={`/projeler/${project.id}`}
                  className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 hover:underline"
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: project.color }} />
                  {project.name}
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_BADGE[task.status]}`}
          >
            {STATUS_LABEL[task.status]}
          </span>
          {next && (
            <button
              onClick={() => save({ status: next.to })}
              className="rounded-md border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {next.label}
            </button>
          )}
          <button
            onClick={onToggle}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label={expanded ? 'Kapat' : 'Düzenle'}
          >
            <ChevronDown className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {expanded && <TaskEditor key={task.id} task={task} save={save} onClose={onToggle} />}
    </li>
  )
}

function TaskEditor({ task, save, onClose }: { task: Task; save: (p: TaskPatch) => void; onClose: () => void }) {
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const del = useDeleteTask()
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

  const today = todayKey()
  const move =
    task.plan_date == null
      ? { to: today, label: 'Bugüne planla' }
      : task.plan_date === today
        ? { to: toKey(addDays(parseKey(today)!, 1)), label: 'Yarına taşı' }
        : { to: toKey(addDays(parseKey(task.plan_date)!, 1)), label: 'Sonraki güne taşı' }

  const label = 'mb-1 block text-xs font-medium text-slate-500'
  const field =
    'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100'

  return (
    <div
      className="space-y-3 border-t border-slate-100 px-4 pt-3 pb-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          ;(document.activeElement as HTMLElement | null)?.blur()
          onClose()
        }
      }}
    >
      <div>
        <label className={label} htmlFor={`title-${task.id}`}>
          Başlık
        </label>
        <input
          id={`title-${task.id}`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          maxLength={500}
          className={field}
        />
      </div>

      <div>
        <label className={label} htmlFor={`desc-${task.id}`}>
          Açıklama
        </label>
        <textarea
          id={`desc-${task.id}`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={commitDescription}
          rows={3}
          placeholder="Detaylar, notlar…"
          className={`${field} resize-y`}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className={label} htmlFor={`status-${task.id}`}>
            Durum
          </label>
          <select
            id={`status-${task.id}`}
            value={task.status}
            onChange={(e) => save({ status: e.target.value as TaskStatus })}
            className={field}
          >
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label} htmlFor={`prio-${task.id}`}>
            Öncelik
          </label>
          <select
            id={`prio-${task.id}`}
            value={task.priority}
            onChange={(e) => save({ priority: Number(e.target.value) })}
            className={field}
          >
            {PRIORITY_LABEL.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label} htmlFor={`project-${task.id}`}>
            Proje
          </label>
          <select
            id={`project-${task.id}`}
            value={task.project_id ?? ''}
            onChange={(e) => save({ project_id: e.target.value ? Number(e.target.value) : null })}
            className={field}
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
          <label className={label} htmlFor={`date-${task.id}`}>
            Tarih
          </label>
          <div className="flex items-center gap-1">
            <input
              id={`date-${task.id}`}
              type="date"
              value={task.plan_date ?? ''}
              onChange={(e) => parseKey(e.target.value) && save({ plan_date: e.target.value })}
              className={field}
            />
            {task.plan_date && (
              <button
                onClick={() => save({ plan_date: null })}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                title="Tarihi kaldır"
                aria-label="Tarihi kaldır"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          onClick={() => save({ plan_date: move.to })}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <CalendarArrowUp className="size-3.5" />
          {move.label}
        </button>
        {task.status !== 'cancelled' && (
          <button
            onClick={() => save({ status: 'cancelled' })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <X className="size-3.5" />
            İptal et
          </button>
        )}

        <div className="ml-auto flex items-center gap-2">
          {confirmDelete ? (
            <>
              <span className="text-xs text-slate-500">Silinsin mi?</span>
              <button
                onClick={() => {
                  lastSaved.current = description // nothing to save for a deleted task
                  del.mutate(task.id)
                }}
                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                autoFocus
              >
                Evet, sil
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Vazgeç
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="size-3.5" />
              Sil
            </button>
          )}
          <button
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  )
}
