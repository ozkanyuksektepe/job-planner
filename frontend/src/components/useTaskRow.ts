import { useEffect, useRef } from 'react'
import type { Task, TaskPatch, TaskStatus } from '../lib/api'
import { addDays, formatShortDate, parseKey, toKey, todayKey } from '../lib/dates'
import { useDeleteTaskWithUndo, useUpdateTask, useUpdateWithUndo } from '../lib/hooks'
import { isTypingTarget } from '../lib/palette'
import { NEXT_STEP } from '../lib/tasks'
import { useSelection } from './Selection'
import { useTaskCursor } from './TaskCursor'

/** The changes a task can get from the page showing it. */
export function useTaskActions(task: Task) {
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
  return { save, saveUndo, setStatus }
}

/**
 * A task on a page, drawn as a row (TaskItem) or a board card (TaskBoard): its changes, and the
 * task keys while the keyboard cursor (J/K) is on it. The element gets `rowRef` and data-task-row.
 */
export function useTaskRow(task: Task, onToggle: () => void) {
  const { save, saveUndo, setStatus } = useTaskActions(task)
  const selecting = !!useSelection()?.active
  const next = NEXT_STEP[task.status]
  const cursor = useTaskCursor()
  const active = cursor?.active === task.id
  const remove = useDeleteTaskWithUndo()
  const rowRef = useRef<HTMLElement | null>(null)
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
    rowRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      keysRef.current(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  return { save, saveUndo, setStatus, cursor, active, rowRef }
}
