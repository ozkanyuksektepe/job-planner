import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type NewTask, type Task, type TaskPatch } from './api'

export const qk = {
  calendar: (from: string, to: string) => ['calendar', from, to] as const,
  calendarAll: ['calendar'] as const,
  tasksByDate: (date: string) => ['tasks', 'date', date] as const,
  tasksAll: ['tasks'] as const,
}

export function useCalendar(from: string, to: string) {
  return useQuery({ queryKey: qk.calendar(from, to), queryFn: () => api.calendar(from, to) })
}

export function useDayTasks(date: string) {
  return useQuery({ queryKey: qk.tasksByDate(date), queryFn: () => api.tasksByDate(date) })
}

function useInvalidateTasks() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.tasksAll }),
      qc.invalidateQueries({ queryKey: qk.calendarAll }),
    ])
}

export function useCreateTask() {
  const qc = useQueryClient()
  const invalidate = useInvalidateTasks()
  return useMutation({
    mutationFn: (t: NewTask) => api.createTask(t),
    onSuccess: (task) => {
      if (task.plan_date) {
        qc.setQueryData<Task[]>(qk.tasksByDate(task.plan_date), (old) => (old ? [...old, task] : old))
      }
    },
    onSettled: invalidate,
  })
}

/**
 * Optimistic: the list for `date` updates immediately; a task moved to another
 * day disappears from it. Rolls back if the server rejects the change.
 */
export function useUpdateTask(date: string) {
  const qc = useQueryClient()
  const invalidate = useInvalidateTasks()
  const key = qk.tasksByDate(date)
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: TaskPatch }) => api.updateTask(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<Task[]>(key)
      qc.setQueryData<Task[]>(key, (old) =>
        old
          ?.map((t) => (t.id === id ? { ...t, ...patch } : t))
          .filter((t) => t.plan_date === date),
      )
      return { prev }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
    },
    onSettled: invalidate,
  })
}

export function useDeleteTask(date: string) {
  const qc = useQueryClient()
  const invalidate = useInvalidateTasks()
  const key = qk.tasksByDate(date)
  return useMutation({
    mutationFn: (id: number) => api.deleteTask(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<Task[]>(key)
      qc.setQueryData<Task[]>(key, (old) => old?.filter((t) => t.id !== id))
      return { prev }
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
    },
    onSettled: invalidate,
  })
}
