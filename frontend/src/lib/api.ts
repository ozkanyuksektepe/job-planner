export type DaySummary = {
  date: string
  total: number
  done: number
  has_note: boolean
}

export type DayNote = {
  date: string
  body: string
  updated_at: string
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
  /** Local HH:MM, or null. */
  plan_time: string | null
  /** Estimated duration in minutes, or null. */
  estimate_minutes: number | null
  sort_order: number
  /** Times the task, while open, was moved to a later day or out of its day. */
  postpone_count: number
  approved_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  /** Set when the task is an occurrence of a repeating series. */
  recurrence_id: number | null
  repeat: Repeat | null
  /** The series' first day: its weekday / day of month is what repeats. */
  repeat_start: string | null
  /** Checklist progress. */
  subtasks_done: number
  subtasks_total: number
}

/** A deleted task, restorable for `days` days after deleted_at. */
export type TrashItem = { id: number; deleted_at: string; task: Task }
export type TrashList = { days: number; items: TrashItem[] }

export type Subtask = {
  id: number
  task_id: number
  title: string
  done: boolean
  sort_order: number
  created_at: string
}

export type Repeat = 'daily' | 'weekdays' | 'weekly' | 'monthly'

export type NewTask = {
  title: string
  project_id?: number | null
  plan_date: string | null
  description?: string
  status?: TaskStatus
  priority?: number
  plan_time?: string | null
  estimate_minutes?: number | null
}

export type TaskPatch = Partial<
  Pick<
    Task,
    | 'project_id'
    | 'title'
    | 'description'
    | 'status'
    | 'priority'
    | 'plan_date'
    | 'plan_time'
    | 'estimate_minutes'
    | 'postpone_count'
  >
>

/** At least one field must be set. */
export type TaskFilter = {
  date?: string
  /** plan_date within [from, to]; give both. */
  from?: string
  to?: string
  /** Open tasks planned before this day. */
  overdue?: string
  /** Tasks without a day. */
  undated?: boolean
  project_id?: number
  status?: TaskStatus
}

export type Project = {
  id: number
  name: string
  description: string
  color: string
  archived: boolean
  due_date: string | null
  created_at: string
  updated_at: string
  stats: { total: number; done: number; draft: number; open: number }
}

export type NewProject = { name: string; description?: string; color?: string; due_date?: string | null }
export type ProjectPatch = Partial<Pick<Project, 'name' | 'description' | 'color' | 'archived' | 'due_date'>>

export type SearchResult = { tasks: Task[]; projects: Project[]; notes: DayNote[] }

export type Stats = {
  by_status: Record<TaskStatus, number>
  overdue: number
  due_today: number
  completed_by_day: { date: string; count: number }[]
  created_in_range: number
}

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

export type BackupInfo = { name: string; size: number; created_at: string }
/** The weekly review of [from, to]. */
export type Review = {
  from: string
  to: string
  completed: Task[]
  open: Task[]
  postponed: Task[]
  planned_count: number
  planned_done: number
  planned_minutes: number
  done_minutes: number
  created: number
  projects: { project_id: number; done: number }[]
}

export type BackupList = { dir: string; keep: number; backups: BackupInfo[] }

export const api = {
  calendar: (from: string, to: string) =>
    request<DaySummary[]>(`/api/calendar?from=${from}&to=${to}`),

  tasks: (f: TaskFilter) => {
    const q = new URLSearchParams()
    if (f.date) q.set('date', f.date)
    if (f.overdue) q.set('overdue', f.overdue)
    if (f.undated) q.set('undated', '1')
    if (f.from && f.to) {
      q.set('from', f.from)
      q.set('to', f.to)
    }
    if (f.project_id != null) q.set('project_id', String(f.project_id))
    if (f.status) q.set('status', f.status)
    return request<Task[]>(`/api/tasks?${q}`)
  },
  createTask: (t: NewTask) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(t) }),
  updateTask: (id: number, patch: TaskPatch) =>
    request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteTask: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
  trash: () => request<TrashList>('/api/trash'),
  restoreTrash: (id: number) => request<Task>(`/api/trash/${id}/restore`, { method: 'POST' }),
  deleteTrash: (id: number) => request<void>(`/api/trash/${id}`, { method: 'DELETE' }),
  emptyTrash: () => request<{ deleted: number }>('/api/trash', { method: 'DELETE' }),
  subtasks: (taskId: number) => request<Subtask[]>(`/api/tasks/${taskId}/subtasks`),
  createSubtask: (taskId: number, title: string) =>
    request<Subtask>(`/api/tasks/${taskId}/subtasks`, { method: 'POST', body: JSON.stringify({ title }) }),
  updateSubtask: (id: number, patch: { title?: string; done?: boolean }) =>
    request<Subtask>(`/api/subtasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteSubtask: (id: number) => request<void>(`/api/subtasks/${id}`, { method: 'DELETE' }),
  setRepeat: (id: number, repeat: Repeat | null) =>
    request<Task>(`/api/tasks/${id}/repeat`, { method: 'PUT', body: JSON.stringify({ repeat }) }),
  reorderTasks: (date: string, ids: number[]) =>
    request<void>('/api/tasks/order', { method: 'PUT', body: JSON.stringify({ date, ids }) }),

  search: (q: string) => request<SearchResult>(`/api/search?q=${encodeURIComponent(q)}`),

  stats: (today: string, days: number) => request<Stats>(`/api/stats?today=${today}&days=${days}`),

  backups: () => request<BackupList>('/api/backups'),
  createBackup: () => request<BackupInfo>('/api/backups', { method: 'POST' }),
  restoreBackup: (name: string) =>
    request<{ restored: string; safety: BackupInfo }>(`/api/backups/${encodeURIComponent(name)}/restore`, {
      method: 'POST',
    }),
  review: (from: string, to: string) => request<Review>(`/api/review?from=${from}&to=${to}`),

  notes: () => request<DayNote[]>('/api/notes'),
  note: (date: string) => request<DayNote>(`/api/notes/${date}`),
  putNote: (date: string, body: string) =>
    request<DayNote>(`/api/notes/${date}`, { method: 'PUT', body: JSON.stringify({ body }) }),

  projects: () => request<Project[]>('/api/projects'),
  project: (id: number) => request<Project>(`/api/projects/${id}`),
  createProject: (p: NewProject) =>
    request<Project>('/api/projects', { method: 'POST', body: JSON.stringify(p) }),
  updateProject: (id: number, patch: ProjectPatch) =>
    request<Project>(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteProject: (id: number) => request<void>(`/api/projects/${id}`, { method: 'DELETE' }),
}
