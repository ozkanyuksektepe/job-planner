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
  project_id?: number | null
  plan_date: string | null
  description?: string
  status?: TaskStatus
  priority?: number
}

export type TaskPatch = Partial<
  Pick<Task, 'project_id' | 'title' | 'description' | 'status' | 'priority' | 'plan_date'>
>

/** At least one field must be set. */
export type TaskFilter = {
  date?: string
  project_id?: number
  status?: TaskStatus
}

export type Project = {
  id: number
  name: string
  description: string
  color: string
  archived: boolean
  created_at: string
  updated_at: string
  stats: { total: number; done: number; draft: number; open: number }
}

export type NewProject = { name: string; description?: string; color?: string }
export type ProjectPatch = Partial<Pick<Project, 'name' | 'description' | 'color' | 'archived'>>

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

  tasks: (f: TaskFilter) => {
    const q = new URLSearchParams()
    if (f.date) q.set('date', f.date)
    if (f.project_id != null) q.set('project_id', String(f.project_id))
    if (f.status) q.set('status', f.status)
    return request<Task[]>(`/api/tasks?${q}`)
  },
  createTask: (t: NewTask) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(t) }),
  updateTask: (id: number, patch: TaskPatch) =>
    request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteTask: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),

  projects: () => request<Project[]>('/api/projects'),
  project: (id: number) => request<Project>(`/api/projects/${id}`),
  createProject: (p: NewProject) =>
    request<Project>('/api/projects', { method: 'POST', body: JSON.stringify(p) }),
  updateProject: (id: number, patch: ProjectPatch) =>
    request<Project>(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteProject: (id: number) => request<void>(`/api/projects/${id}`, { method: 'DELETE' }),
}
