export type DaySummary = {
  date: string
  total: number
  done: number
}

export type TaskStatus = 'draft' | 'approved' | 'in_progress' | 'done' | 'cancelled'

export type Task = {
  id: number
  project_id: number | null
  title: string
  description: string
  status: TaskStatus
  priority: number
  plan_date: string | null
  sort_order: number
  approved_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type NewTask = {
  title: string
  plan_date: string | null
  description?: string
  status?: TaskStatus
  priority?: number
}

export type TaskPatch = Partial<Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'plan_date'>>

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, body?.error ?? res.statusText)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  calendar: (from: string, to: string) =>
    request<DaySummary[]>(`/api/calendar?from=${from}&to=${to}`),

  tasksByDate: (date: string) => request<Task[]>(`/api/tasks?date=${date}`),
  createTask: (t: NewTask) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(t) }),
  updateTask: (id: number, patch: TaskPatch) =>
    request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteTask: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
}
