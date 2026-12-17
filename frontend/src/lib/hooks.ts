import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import {
  api,
  type NewProject,
  type NewTask,
  type Project,
  type ProjectPatch,
  type Task,
  type TaskFilter,
  type TaskPatch,
} from './api'

export const qk = {
  calendar: (from: string, to: string) => ['calendar', from, to] as const,
  calendarAll: ['calendar'] as const,
  tasks: (f: TaskFilter) => ['tasks', f] as const,
  tasksAll: ['tasks'] as const,
  projects: ['projects'] as const,
}

/** Whether a task belongs in a list loaded with filter f. */
function matches(t: Task, f: TaskFilter): boolean {
  if (f.date !== undefined && t.plan_date !== f.date) return false
  if (f.project_id !== undefined && t.project_id !== f.project_id) return false
  if (f.status !== undefined && t.status !== f.status) return false
  return true
}

const filterOf = (key: QueryKey) => key[1] as TaskFilter

// ---- queries ----

export function useCalendar(from: string, to: string) {
  return useQuery({ queryKey: qk.calendar(from, to), queryFn: () => api.calendar(from, to) })
}

export function useTasks(f: TaskFilter) {
  return useQuery({ queryKey: qk.tasks(f), queryFn: () => api.tasks(f) })
}

export const useDayTasks = (date: string) => useTasks({ date })
export const useDraftTasks = () => useTasks({ status: 'draft' })

export function useProjects() {
  return useQuery({ queryKey: qk.projects, queryFn: api.projects })
}

/** A project from the cached list; undefined while loading or if missing. */
export function useProject(id: number) {
  const q = useProjects()
  return { ...q, data: q.data?.find((p) => p.id === id) }
}

// ---- task mutations ----

function useInvalidateAll() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.tasksAll }),
      qc.invalidateQueries({ queryKey: qk.calendarAll }),
      qc.invalidateQueries({ queryKey: qk.projects }),
    ])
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
    onSuccess: (task) => {
      for (const [key, list] of qc.getQueriesData<Task[]>({ queryKey: qk.tasksAll })) {
        if (list && matches(task, filterOf(key))) qc.setQueryData<Task[]>(key, [...list, task])
      }
    },
    onSettled: invalidate,
  })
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

// ---- project mutations ----

export function useCreateProject() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (p: NewProject) => api.createProject(p),
    onSettled: invalidate,
  })
}

export function useUpdateProject() {
  const qc = useQueryClient()
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: ProjectPatch }) => api.updateProject(id, patch),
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

/** Deleting a project keeps its tasks; they just lose the project. */
export function useDeleteProject() {
  const invalidate = useInvalidateAll()
  return useMutation({
    mutationFn: (id: number) => api.deleteProject(id),
    onSettled: invalidate,
  })
}
