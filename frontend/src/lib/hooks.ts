import { useCallback, useSyncExternalStore } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { type MemoInput, type Topic,
  api,
  type NewProject,
  type NewTask,
  type Project,
  type ProjectPatch,
  type RepeatRule,
  type Review,
  type TemplateInput,
  type ApplyTemplate,
  type SearchResult,
  type Subtask,
  type Task,
  type TaskFilter,
  type TaskPatch,
  type Trashed,
  type TrashList,
} from './api'
import { isClosed } from './tasks'
import { todayKey } from './dates'
import { toast } from './toast'

/** Mutations whose callers show their own error; the rest get a toast (see main.tsx). */
const SHOWS_OWN_ERROR = { showsOwnError: true }

export const qk = {
  calendar: (from: string, to: string) => ['calendar', from, to] as const,
  calendarAll: ['calendar'] as const,
  tasks: (f: TaskFilter) => ['tasks', f] as const,
  tasksAll: ['tasks'] as const,
  projects: ['projects'] as const,
  note: (date: string) => ['notes', date] as const,
  notesAll: ['notes'] as const,
  notesList: ['notes', 'list'] as const,
  memos: ['notes', 'memos'] as const,
  topics: ['notes', 'topics'] as const,
  search: (q: string) => ['search', q] as const,
  searchAll: ['search'] as const,
  stats: (today: string, days: number) => ['stats', today, days] as const,
  statsAll: ['stats'] as const,
  backups: ['backups'] as const,
  trash: ['trash'] as const,
  review: (from: string, to: string) => ['review', from, to] as const,
  reviewAll: ['review'] as const,
  subtasks: (taskId: number) => ['subtasks', taskId] as const,
  subtasksAll: ['subtasks'] as const,
  series: (taskId: number) => ['series', taskId] as const,
  seriesAll: ['series'] as const,
  templates: ['templates'] as const,
  tags: ['tags'] as const,
}

/** Whether a task belongs in a list loaded with filter f. */
function matches(t: Task, f: TaskFilter): boolean {
  if (f.date !== undefined && t.plan_date !== f.date) return false
  if (f.overdue !== undefined) {
    if (t.plan_date == null || t.plan_date >= f.overdue || isClosed(t.status)) return false
  }
  if (f.from !== undefined && f.to !== undefined) {
    if (t.plan_date == null || t.plan_date < f.from || t.plan_date > f.to) return false
  }
  if (f.undated && t.plan_date != null) return false
  if (f.project_id !== undefined && t.project_id !== f.project_id) return false
  if (f.status !== undefined && t.status !== f.status) return false
  if (f.tag !== undefined && !t.tags.includes(f.tag)) return false
  return true
}

const filterOf = (key: QueryKey) => key[1] as TaskFilter

// ---- queries ----

export function useCalendar(from: string, to: string) {
  return useQuery({ queryKey: qk.calendar(from, to), queryFn: () => api.calendar(from, to) })
}

// Tasks deleted with an undo window: hidden at once, deleted on the server when the
// window ends. Lists filter them out even if a refetch brings them back meanwhile.
let hiddenIds: ReadonlySet<number> = new Set()
const hiddenListeners = new Set<() => void>()
function setHidden(id: number, hidden: boolean) {
  const next = new Set(hiddenIds)
  if (hidden) next.add(id)
  else next.delete(id)
  hiddenIds = next
  hiddenListeners.forEach((l) => l())
}
function useHiddenIds() {
  return useSyncExternalStore(
    (l) => {
      hiddenListeners.add(l)
      return () => hiddenListeners.delete(l)
    },
    () => hiddenIds,
  )
}

export function useTasks(f: TaskFilter, enabled = true) {
  const hidden = useHiddenIds()
  const select = useCallback(
    (list: Task[]) => (hidden.size ? list.filter((t) => !hidden.has(t.id)) : list),
    [hidden],
  )
  return useQuery({ queryKey: qk.tasks(f), queryFn: () => api.tasks(f), select, enabled })
}

export const useDayTasks = (date: string) => useTasks({ date })
export const useDraftTasks = () => useTasks({ status: 'draft' })
export const useUndatedTasks = () => useTasks({ undated: true })

export function useProjects() {
  return useQuery({ queryKey: qk.projects, queryFn: api.projects })
}

/** A project from the cached list; undefined while loading or if missing. */
export function useProject(id: number) {
  const q = useProjects()
  return { ...q, data: q.data?.find((p) => p.id === id) }
}

export function useStats(today: string, days: number) {
  return useQuery({ queryKey: qk.stats(today, days), queryFn: () => api.stats(today, days) })
}

export function useSearch(q: string) {
  const hidden = useHiddenIds()
  const select = useCallback(
    (r: SearchResult) => (hidden.size ? { ...r, tasks: r.tasks.filter((t) => !hidden.has(t.id)) } : r),
    [hidden],
  )
  return useQuery({
    queryKey: qk.search(q.trim()),
    queryFn: () => api.search(q.trim()),
    enabled: q.trim() !== '',
    placeholderData: keepPreviousData,
    select,
  })
}

export function useDayNote(date: string) {
  return useQuery({ queryKey: qk.note(date), queryFn: () => api.note(date) })
}

export function useNotes() {
  return useQuery({ queryKey: qk.notesList, queryFn: api.notes })
}

export function useSaveNote(date: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: string) => api.putNote(date, body),
    meta: SHOWS_OWN_ERROR,
    onSuccess: (note) => qc.setQueryData(qk.note(date), note),
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.notesList }),
        qc.invalidateQueries({ queryKey: qk.trash }), // an emptied note goes there
        qc.invalidateQueries({ queryKey: qk.calendarAll }),
        qc.invalidateQueries({ queryKey: qk.searchAll }),
      ]),
  })
}

export function useMemos() {
  return useQuery({ queryKey: qk.memos, queryFn: api.memos })
}

function useInvalidateMemos() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.memos }),
      qc.invalidateQueries({ queryKey: qk.topics }),
      qc.invalidateQueries({ queryKey: qk.calendarAll }),
      qc.invalidateQueries({ queryKey: qk.searchAll }),
    ])
}

/** Creates a note dated today, or (with an id) rewrites one. */
export function useSaveMemo() {
  const invalidate = useInvalidateMemos()
  return useMutation({
    mutationFn: async ({ id, newTopic, ...memo }: MemoInput & { id?: number; newTopic?: string }) => {
      // A topic named in the note box is opened first (an existing name gives that topic).
      if (newTopic && memo.project_id !== null) memo.topic_id = (await api.createTopic(memo.project_id, newTopic)).id
      return id === undefined ? api.createMemo({ ...memo, date: todayKey() }) : api.updateMemo(id, memo)
    },
    onSuccess: invalidate,
  })
}

export function useTopics() {
  return useQuery({ queryKey: qk.topics, queryFn: api.topics })
}

/** Opens a topic in a project, or (with an id) renames one. */
export function useSaveTopic() {
  const qc = useQueryClient()
  const invalidate = useInvalidateMemos()
  return useMutation({
    mutationFn: ({ id, project_id, name }: { id?: number; project_id: number; name: string }) =>
      id === undefined ? api.createTopic(project_id, name) : api.renameTopic(id, name),
    onSuccess: (topic) => {
      // In the list at once, so its page can open without waiting for the refetch.
      qc.setQueryData<Topic[]>(qk.topics, (list) => list && [...list.filter((t) => t.id !== topic.id), topic])
      return invalidate()
    },
  })
}

export function useDeleteTopic() {
  const invalidate = useInvalidateMemos()
  return useMutation({ mutationFn: (id: number) => api.deleteTopic(id), onSettled: invalidate })
}

export const useDeleteMemo = () => useDeleteToTrash(api.deleteMemo)

// ---- task mutations ----

function useInvalidateAll() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.tasksAll }),
      qc.invalidateQueries({ queryKey: qk.calendarAll }),
      qc.invalidateQueries({ queryKey: qk.projects }),
      qc.invalidateQueries({ queryKey: qk.searchAll }),
      qc.invalidateQueries({ queryKey: qk.statsAll }),
      qc.invalidateQueries({ queryKey: qk.trash }),
      qc.invalidateQueries({ queryKey: qk.reviewAll }),
      qc.invalidateQueries({ queryKey: qk.tags }),
      qc.invalidateQueries({ queryKey: qk.seriesAll }),
      qc.invalidateQueries({ queryKey: qk.memos }),
      qc.invalidateQueries({ queryKey: qk.topics }),
    ])
}

// ---- tags ----

export function useTags() {
  return useQuery({ queryKey: qk.tags, queryFn: api.tags })
}

export function useCreateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api.createTag(name),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.tags }),
  })
}

export function useTagTasks(tag: string) {
  return useTasks({ tag })
}

/** Renames a tag everywhere (merging into an existing one), or removes it when name is null. */
export function useChangeTag() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ tag, name }: { tag: string; name: string | null }) =>
      name == null ? api.deleteTag(tag) : api.renameTag(tag, name),
    onSettled: () => Promise.all([invalidate(), qc.invalidateQueries({ queryKey: qk.templates })]),
  })
}

// ---- templates ----

export function useTemplates() {
  return useQuery({ queryKey: qk.templates, queryFn: api.templates })
}

export function useSaveTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: TemplateInput }) =>
      id ? api.updateTemplate(id, input) : api.createTemplate(input),
    meta: SHOWS_OWN_ERROR,
    onSettled: () => qc.invalidateQueries({ queryKey: qk.templates }),
  })
}

export const useDeleteTemplate = () => useDeleteToTrash(api.deleteTemplate)

/**
 * Saves a task as a template: its fields as the editor shows them (text typed a moment ago
 * may not be saved yet) and its checklist titles.
 */
export function useTemplateFromTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ task, title, description }: { task: Task; title: string; description: string }) => {
      const subs = await api.subtasks(task.id)
      return api.createTemplate({
        name: title,
        title,
        description,
        project_id: task.project_id,
        priority: task.priority,
        plan_time: task.plan_time,
        estimate_minutes: task.estimate_minutes,
        subtasks: subs.map((s) => s.title),
        tags: task.tags,
      })
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.templates }),
  })
}

/** Adds a task from a template (with its checklist). */
export function useApplyTemplate() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: ApplyTemplate }) => api.applyTemplate(id, input),
    onSettled: invalidate,
  })
}

// ---- trash ----

export const useTrash = () => useQuery({ queryKey: qk.trash, queryFn: api.trash })

/** Restores a trash item, then refreshes everything it may show up in. */
function useRestore() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return async (id: number) => {
    const item = await api.restoreTrash(id)
    // The note box starts from what is cached: it must not start from the text before the restore.
    if (item.kind === 'day_note') qc.removeQueries({ queryKey: qk.note(item.day_note.date) })
    void invalidate()
    void qc.invalidateQueries({ queryKey: qk.templates })
    void qc.invalidateQueries({ queryKey: qk.notesList })
    return item
  }
}

/** Puts something deleted back where it was. */
export const useRestoreTrash = () => useMutation({ mutationFn: useRestore() })

/**
 * Deletes a note, project or template, which moves it to the trash; the toast offers to undo
 * that. The toast is shown from here because what was deleted usually leaves the page, and with
 * it the callbacks of its own mutate().
 */
function useDeleteToTrash(del: (id: number) => Promise<Trashed>) {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  const restore = useRestore()
  return useMutation({
    mutationFn: ({ id }: { id: number; message: string }) => del(id),
    onSuccess: ({ trash_id }, { message }) => {
      toast({
        message,
        undo: () => {
          restore(trash_id).catch((e: Error) => toast({ message: `Geri getirilemedi: ${e.message}` }))
        },
      })
    },
    onSettled: () => Promise.all([invalidate(), qc.invalidateQueries({ queryKey: qk.templates })]),
  })
}

/** Removes trash items for good: one id, or every item when id is null. */
export function useDeleteTrash() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number | null) => (id == null ? api.emptyTrash().then(() => undefined) : api.deleteTrash(id)),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: qk.trash })
      qc.setQueryData<TrashList>(qk.trash, (old) =>
        old && { ...old, items: id == null ? [] : old.items.filter((it) => it.id !== id) },
      )
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.trash }),
  })
}

/**
 * Applies fn to every cached task list (then drops tasks that no longer match
 * that list's filter) and returns a snapshot for rollback.
 */
async function updateTaskLists(qc: ReturnType<typeof useQueryClient>, fn: (list: Task[]) => Task[]) {
  await qc.cancelQueries({ queryKey: qk.tasksAll })
  const snapshot = qc.getQueriesData<Task[]>({ queryKey: qk.tasksAll })
  for (const [key, list] of snapshot) {
    if (!list) continue
    const f = filterOf(key)
    qc.setQueryData<Task[]>(key, fn(list).filter((t) => matches(t, f)))
  }
  return snapshot
}

function restore(qc: ReturnType<typeof useQueryClient>, snapshot?: [QueryKey, Task[] | undefined][]) {
  snapshot?.forEach(([key, data]) => qc.setQueryData(key, data))
}

export function useCreateTask() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (t: NewTask) => api.createTask(t),
    meta: SHOWS_OWN_ERROR,
    onSuccess: (task) => {
      for (const [key, list] of qc.getQueriesData<Task[]>({ queryKey: qk.tasksAll })) {
        if (!list || !matches(task, filterOf(key))) continue
        // A day (and the undated list) shows its newest task first; other lists are re-sorted by the refetch.
        const f = filterOf(key)
        qc.setQueryData<Task[]>(key, f.date || f.undated ? [task, ...list] : [...list, task])
      }
    },
    onSettled: invalidate,
  })
}

/**
 * Adds several tasks at once, e.g. lines picked in a note, so that they end up in the given order.
 * Reports what was added even if a later one failed; undo moves them to the trash.
 */
export function useAddTasks() {
  const invalidate = useInvalidateAll()
  return async (tasks: NewTask[]) => {
    const created: Task[] = []
    let error: Error | null = null
    try {
      // A new task goes to the top of its day, so the last one is added first.
      for (const t of [...tasks].reverse()) created.unshift(await api.createTask(t))
    } catch (e) {
      error = e as Error
    }
    await invalidate()
    const undo = async () => {
      try {
        for (const t of created) await api.deleteTask(t.id)
      } catch (e) {
        toast({ message: `Geri alınamadı: ${(e as Error).message}` })
      }
      await invalidate()
    }
    return { created, error, undo }
  }
}

/** Optimistic across every open list; rolls back if the server rejects it. */
export function useUpdateTask() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: TaskPatch }) => api.updateTask(id, patch),
    onMutate: async ({ id, patch }) => ({
      snapshot: await updateTaskLists(qc, (list) => list.map((t) => (t.id === id ? { ...t, ...patch } : t))),
    }),
    onError: (_e, _v, ctx) => restore(qc, ctx?.snapshot),
    onSettled: invalidate,
  })
}

export function useSubtasks(taskId: number) {
  return useQuery({ queryKey: qk.subtasks(taskId), queryFn: () => api.subtasks(taskId) })
}

/**
 * Add, check, rename and remove checklist steps. Each change shows at once in the checklist
 * and in the task's done/total on every list; the server's answer then replaces both.
 */
export function useSubtaskActions(taskId: number) {
  const qc = useQueryClient()
  const key = qk.subtasks(taskId)

  const apply = async (fn: (list: Subtask[]) => Subtask[]) => {
    await qc.cancelQueries({ queryKey: key })
    const before = qc.getQueryData<Subtask[]>(key)
    const after = fn(before ?? [])
    qc.setQueryData<Subtask[]>(key, after)
    const tasks = await updateTaskLists(qc, (list) =>
      list.map((t) =>
        t.id === taskId
          ? { ...t, subtasks_total: after.length, subtasks_done: after.filter((s) => s.done).length }
          : t,
      ),
    )
    return { before, tasks }
  }
  const options = {
    onError: (_e: unknown, _v: unknown, ctx?: { before?: Subtask[]; tasks: [QueryKey, Task[] | undefined][] }) => {
      if (ctx) {
        qc.setQueryData(key, ctx.before)
        restore(qc, ctx.tasks)
      }
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: key }),
        qc.invalidateQueries({ queryKey: qk.tasksAll }),
        qc.invalidateQueries({ queryKey: qk.searchAll }),
        qc.invalidateQueries({ queryKey: qk.seriesAll }),
      ]),
  }

  const add = useMutation({
    mutationFn: (title: string) => api.createSubtask(taskId, title),
    onMutate: (title: string) =>
      apply((list) => [
        ...list,
        { id: -Date.now(), task_id: taskId, title, done: false, sort_order: list.length, created_at: '' },
      ]),
    ...options,
  })
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: { title?: string; done?: boolean } }) =>
      api.updateSubtask(id, patch),
    onMutate: ({ id, patch }) => apply((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s))),
    ...options,
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteSubtask(id),
    onMutate: (id: number) => apply((list) => list.filter((s) => s.id !== id)),
    ...options,
  })

  return {
    add: (title: string) => add.mutate(title),
    toggle: (s: Subtask) => update.mutate({ id: s.id, patch: { done: !s.done } }),
    rename: (s: Subtask, title: string) => update.mutate({ id: s.id, patch: { title } }),
    remove: (s: Subtask) => remove.mutate(s.id),
  }
}

/** Makes a task repeat, changes its series, or ends it (null). Occurrences change on the server. */
export function useSetRepeat() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, rule }: { id: number; rule: RepeatRule | null }) => api.setRepeat(id, rule),
    meta: SHOWS_OWN_ERROR,
    onSettled: invalidate,
  })
}

/** What differs between an occurrence and its series. */
export function useSeriesState(taskId: number, enabled: boolean) {
  return useQuery({ queryKey: qk.series(taskId), queryFn: () => api.seriesState(taskId), enabled })
}

/** Makes the later occurrences of a task's series take over its changes. */
export function useApplyToSeries() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: async (id: number) => {
      // The click also saves the field that was being typed in: let that (and any other save
      // under way) arrive first. This mutation itself counts as one.
      for (let i = 0; i < 60 && qc.isMutating() > 1; i++) await new Promise((r) => setTimeout(r, 50))
      return api.applyToSeries(id)
    },
    onSettled: () => Promise.all([invalidate(), qc.invalidateQueries({ queryKey: qk.subtasksAll })]),
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (id: number) => api.deleteTask(id),
    onMutate: async (id) => ({
      snapshot: await updateTaskLists(qc, (list) => list.filter((t) => t.id !== id)),
    }),
    onError: (_e, _v, ctx) => restore(qc, ctx?.snapshot),
    onSettled: invalidate,
  })
}

/**
 * Deletes a task with a few seconds to undo: it disappears at once and is removed on
 * the server only when the toast goes away (or the page closes).
 */
export function useDeleteTaskWithUndo() {
  const invalidate = useInvalidateAll()
  return (arg: Task | Task[]) => {
    const tasks = Array.isArray(arg) ? arg : [arg]
    if (tasks.length === 0) return
    const hide = (v: boolean) => tasks.forEach((t) => setHidden(t.id, v))
    hide(true)
    toast({
      message:
        tasks.length === 1
          ? `“${short(tasks[0].title)}” çöp kutusuna taşındı`
          : `${tasks.length} görev çöp kutusuna taşındı`,
      undo: () => hide(false),
      onExpire: () => {
        void Promise.all(
          tasks.map((t) =>
            fetch(`/api/tasks/${t.id}`, { method: 'DELETE', keepalive: true })
              .then((res) => {
                if (!res.ok && res.status !== 404) throw new Error(res.statusText)
                return true
              })
              .catch(() => false),
          ),
        )
          .then((ok) => {
            const failed = ok.filter((x) => !x).length
            if (failed) toast({ message: failed === 1 && tasks.length === 1 ? `“${short(tasks[0].title)}” silinemedi` : `${failed} görev silinemedi` })
          })
          .finally(() => {
            void invalidate().then(() => hide(false))
          })
      },
    })
  }
}

/**
 * Updates tasks and offers to undo it: the toast's undo puts back the fields the
 * patch changed, as they were.
 */
export function useUpdateWithUndo() {
  const update = useUpdateTask()
  return (tasks: Task[], patch: TaskPatch, message: string) => {
    const before = tasks.map((t) => {
      const prev: TaskPatch = {}
      for (const k of Object.keys(patch) as (keyof TaskPatch)[]) (prev as Record<string, unknown>)[k] = t[k]
      // Moving a task later counts as putting it off; undoing the move takes that back too.
      if ('plan_date' in patch && !('postpone_count' in patch)) prev.postpone_count = t.postpone_count
      return { id: t.id, prev }
    })
    for (const t of tasks) update.mutate({ id: t.id, patch })
    toast({
      message,
      undo: () => before.forEach(({ id, prev }) => update.mutate({ id, patch: prev })),
    })
  }
}

/** Changes each task's tags its own way, with one undo putting all of them back. */
export function useTagWithUndo() {
  const update = useUpdateTask()
  return (tasks: Task[], change: (tags: string[]) => string[], message: (n: number) => string) => {
    const changes = tasks
      .map((t) => ({ id: t.id, before: t.tags, after: [...new Set(change(t.tags))].sort() }))
      .filter((c) => c.before.join() !== c.after.join())
    for (const c of changes) update.mutate({ id: c.id, patch: { tags: c.after } })
    if (changes.length)
      toast({
        message: message(changes.length),
        undo: () => changes.forEach((c) => update.mutate({ id: c.id, patch: { tags: c.before } })),
      })
  }
}

const short = (s: string) => (s.length > 40 ? s.slice(0, 39) + '…' : s)

/** Reorders a day's tasks: ids in their new order (others keep theirs, after them). */
export function useReorderTasks(date: string) {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  const key = qk.tasks({ date })
  return useMutation({
    mutationFn: (ids: number[]) => api.reorderTasks(date, ids),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<Task[]>(key)
      qc.setQueryData<Task[]>(key, (old) => {
        if (!old) return old
        const byId = new Map(old.map((t) => [t.id, t]))
        const listed = ids.map((id) => byId.get(id)).filter((t): t is Task => !!t)
        return [...listed, ...old.filter((t) => !ids.includes(t.id))]
      })
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSettled: invalidate,
  })
}

// ---- project mutations ----

export function useCreateProject() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (p: NewProject) => api.createProject(p),
    meta: SHOWS_OWN_ERROR,
    onSettled: invalidate,
  })
}

export function useUpdateProject() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: ProjectPatch }) => api.updateProject(id, patch),
    meta: SHOWS_OWN_ERROR,
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: qk.projects })
      const prev = qc.getQueryData<Project[]>(qk.projects)
      qc.setQueryData<Project[]>(qk.projects, (old) => old?.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.projects, ctx.prev),
    onSettled: invalidate,
  })
}

/** Deleting a project keeps its tasks and notes; they just lose the project. */
export const useDeleteProject = () => useDeleteToTrash(api.deleteProject)

// ---- backups ----

export function useBackups() {
  return useQuery({ queryKey: qk.backups, queryFn: api.backups })
}

export function useCreateBackup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.createBackup,
    meta: SHOWS_OWN_ERROR,
    onSettled: () => qc.invalidateQueries({ queryKey: qk.backups }),
  })
}

/** Chooses the second backup folder ('' turns it off); existing backups are copied there at once. */
export function useSetBackupMirror() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.setBackupMirror,
    meta: SHOWS_OWN_ERROR,
    onSettled: () => qc.invalidateQueries({ queryKey: qk.backups }),
  })
}

/**
 * Replaces all data with a backup's. The server first backs up the data as it was; the toast
 * offers to go back to that copy. Every cached query is refetched afterwards.
 */
export function useRestoreBackup() {
  const qc = useQueryClient()
  const mutation = useMutation({
    mutationFn: api.restoreBackup,
    meta: SHOWS_OWN_ERROR,
    onSettled: () => {
      // Pages not open now must not start from (and save over) notes as they were before.
      qc.removeQueries({ queryKey: qk.notesAll, type: 'inactive' })
      return qc.invalidateQueries()
    },
  })
  return mutation
}

export function useReview(from: string, to: string) {
  const hidden = useHiddenIds()
  const select = useCallback(
    (r: Review) => {
      if (!hidden.size) return r
      const shown = (list: Task[]) => list.filter((t) => !hidden.has(t.id))
      return { ...r, completed: shown(r.completed), open: shown(r.open), postponed: shown(r.postponed) }
    },
    [hidden],
  )
  return useQuery({ queryKey: qk.review(from, to), queryFn: () => api.review(from, to), select })
}
