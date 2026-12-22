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
  /** The rest of the series' rule (see RepeatRule). */
  repeat_interval: number | null
  repeat_weekdays: number[]
  repeat_month_week: number | null
  /** Checklist progress. */
  subtasks_done: number
  subtasks_total: number
  /** Tags, lowercase and sorted ("telefon", "bekliyor"). */
  tags: string[]
  /** Search results only: the checklist steps that made the task match. */
  matched_steps?: string[]
}

/** A tag (in use, or created on the tags page), with how many tasks carry it and how many of those are open. */
export type TagCount = { tag: string; total: number; open: number }

/** Something deleted, restorable for `days` days after deleted_at. */
export type TrashItem = { id: number; deleted_at: string } & (
  | { kind: 'task'; task: Task }
  | { kind: 'memo'; memo: Memo }
  | { kind: 'day_note'; day_note: DayNote }
  /** topics, memos and tasks: what belonged to the project and comes back to it. */
  | { kind: 'project'; project: Project & { topics: Topic[]; memos: unknown[]; tasks: number[] } }
  | { kind: 'template'; template: Template }
)
/** The answer to a delete: the item to restore to undo it. */
export type Trashed = { trash_id: number }
export type TrashList = { days: number; items: TrashItem[] }

export type Subtask = {
  id: number
  task_id: number
  title: string
  done: boolean
  sort_order: number
  created_at: string
}

export type SeriesField =
  | 'title'
  | 'description'
  | 'subtasks'
  | 'tags'
  | 'priority'
  | 'project_id'
  | 'plan_time'
  | 'estimate_minutes'
/** How an occurrence differs from its series, and how many later ones were not started yet. */
export type SeriesState = { changed: SeriesField[]; upcoming: number }

export type Repeat = 'daily' | 'weekdays' | 'weekly' | 'monthly'

/**
 * How a series repeats: every `interval` days / weeks / months (monthly with 12 = yearly).
 * Weekly: on ISO `weekdays` (Mon=1 … Sun=7; empty = the first day's weekday).
 * Monthly: on the first day's weekday in week `month_week` (1–4, -1 = last) of the month,
 * or, when null, on the first day's day of the month.
 */
export type RepeatRule = { repeat: Repeat; interval: number; weekdays: number[]; month_week: number | null }

export type Template = {
  id: number
  name: string
  title: string
  description: string
  project_id: number | null
  priority: number
  plan_time: string | null
  estimate_minutes: number | null
  subtasks: string[]
  tags: string[]
  created_at: string
  updated_at: string
}

export type TemplateInput = Omit<Template, 'id' | 'created_at' | 'updated_at'>

export type ApplyTemplate = {
  plan_date: string | null
  title?: string
  project_id?: number | null
  priority?: number
  plan_time?: string | null
  estimate_minutes?: number | null
  /** Added to the template's tags. */
  tags?: string[]
}

export type NewTask = {
  title: string
  project_id?: number | null
  plan_date: string | null
  description?: string
  status?: TaskStatus
  priority?: number
  plan_time?: string | null
  estimate_minutes?: number | null
  tags?: string[]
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
    | 'tags'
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
  /** Tasks carrying this tag. */
  tag?: string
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

export type SearchResult = { tasks: Task[]; projects: Project[]; notes: DayNote[]; memos: Memo[] }

/** A note written on the notes page; `date` is the day it was written. */
export type Memo = {
  id: number
  date: string
  project_id: number | null
  /** A topic of that project, if the note is under one. */
  topic_id: number | null
  body: string
  created_at: string
  updated_at: string
}
export type MemoInput = { project_id: number | null; topic_id: number | null; body: string }

/** A title inside a project that groups notes. */
export type Topic = { id: number; project_id: number; name: string; created_at: string }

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

/** Why a backup was made: daily, by hand, before an app update, before going back to a backup. */
export type BackupKind = 'auto' | 'manual' | 'update' | 'restore'
export type BackupInfo = { name: string; kind: BackupKind; size: number; created_at: string }
/** The second folder backups are copied to: dir is '' when off, suggested '' without iCloud Drive. */
export type BackupMirror = { dir: string; error: string; suggested: string }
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

export type BackupList = { dir: string; keep: number; mirror: BackupMirror; backups: BackupInfo[] }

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
    if (f.tag) q.set('tag', f.tag)
    return request<Task[]>(`/api/tasks?${q}`)
  },
  createTask: (t: NewTask) => request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(t) }),
  updateTask: (id: number, patch: TaskPatch) =>
    request<Task>(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteTask: (id: number) => request<void>(`/api/tasks/${id}`, { method: 'DELETE' }),
  trash: () => request<TrashList>('/api/trash'),
  restoreTrash: (id: number) => request<TrashItem>(`/api/trash/${id}/restore`, { method: 'POST' }),
  deleteTrash: (id: number) => request<void>(`/api/trash/${id}`, { method: 'DELETE' }),
  emptyTrash: () => request<{ deleted: number }>('/api/trash', { method: 'DELETE' }),
  subtasks: (taskId: number) => request<Subtask[]>(`/api/tasks/${taskId}/subtasks`),
  createSubtask: (taskId: number, title: string) =>
    request<Subtask>(`/api/tasks/${taskId}/subtasks`, { method: 'POST', body: JSON.stringify({ title }) }),
  updateSubtask: (id: number, patch: { title?: string; done?: boolean }) =>
    request<Subtask>(`/api/subtasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteSubtask: (id: number) => request<void>(`/api/subtasks/${id}`, { method: 'DELETE' }),
  seriesState: (id: number) => request<SeriesState>(`/api/tasks/${id}/series`),
  applyToSeries: (id: number) => request<{ updated: number }>(`/api/tasks/${id}/series`, { method: 'POST' }),
  setRepeat: (id: number, rule: RepeatRule | null) =>
    request<Task>(`/api/tasks/${id}/repeat`, { method: 'PUT', body: JSON.stringify(rule ?? { repeat: null }) }),

  tags: () => request<TagCount[]>('/api/tags'),
  createTag: (name: string) =>
    request<TagCount>('/api/tags', { method: 'POST', body: JSON.stringify({ name }) }),
  renameTag: (tag: string, name: string) =>
    request<{ changed: number }>(`/api/tags/${encodeURIComponent(tag)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  deleteTag: (tag: string) =>
    request<{ changed: number }>(`/api/tags/${encodeURIComponent(tag)}`, { method: 'DELETE' }),

  templates: () => request<Template[]>('/api/templates'),
  createTemplate: (t: TemplateInput) =>
    request<Template>('/api/templates', { method: 'POST', body: JSON.stringify(t) }),
  updateTemplate: (id: number, t: TemplateInput) =>
    request<Template>(`/api/templates/${id}`, { method: 'PUT', body: JSON.stringify(t) }),
  deleteTemplate: (id: number) => request<Trashed>(`/api/templates/${id}`, { method: 'DELETE' }),
  applyTemplate: (id: number, a: ApplyTemplate) =>
    request<Task>(`/api/templates/${id}/apply`, { method: 'POST', body: JSON.stringify(a) }),
  templateFromTask: (taskId: number, name = '') =>
    request<Template>(`/api/tasks/${taskId}/template`, { method: 'POST', body: JSON.stringify({ name }) }),
  reorderTasks: (date: string, ids: number[]) =>
    request<void>('/api/tasks/order', { method: 'PUT', body: JSON.stringify({ date, ids }) }),

  search: (q: string) => request<SearchResult>(`/api/search?q=${encodeURIComponent(q)}`),

  stats: (today: string, days: number) => request<Stats>(`/api/stats?today=${today}&days=${days}`),

  backups: () => request<BackupList>('/api/backups'),
  createBackup: () => request<BackupInfo & { mirror_error: string }>('/api/backups', { method: 'POST' }),
  setBackupMirror: (dir: string) =>
    request<BackupMirror>('/api/backups/mirror', { method: 'PUT', body: JSON.stringify({ dir }) }),
  restoreBackup: (name: string) =>
    request<{ restored: string; safety: BackupInfo }>(`/api/backups/${encodeURIComponent(name)}/restore`, {
      method: 'POST',
    }),
  review: (from: string, to: string) => request<Review>(`/api/review?from=${from}&to=${to}`),

  notes: () => request<DayNote[]>('/api/notes'),
  note: (date: string) => request<DayNote>(`/api/notes/${date}`),
  putNote: (date: string, body: string) =>
    request<DayNote>(`/api/notes/${date}`, { method: 'PUT', body: JSON.stringify({ body }) }),

  memos: () => request<Memo[]>('/api/memos'),
  createMemo: (memo: MemoInput & { date: string }) =>
    request<Memo>('/api/memos', { method: 'POST', body: JSON.stringify(memo) }),
  updateMemo: (id: number, memo: MemoInput) =>
    request<Memo>(`/api/memos/${id}`, { method: 'PUT', body: JSON.stringify(memo) }),
  topics: () => request<Topic[]>('/api/topics'),
  createTopic: (project_id: number, name: string) =>
    request<Topic>('/api/topics', { method: 'POST', body: JSON.stringify({ project_id, name }) }),
  renameTopic: (id: number, name: string) =>
    request<Topic>(`/api/topics/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  deleteTopic: (id: number) => request<void>(`/api/topics/${id}`, { method: 'DELETE' }),
  deleteMemo: (id: number) => request<Trashed>(`/api/memos/${id}`, { method: 'DELETE' }),

  projects: () => request<Project[]>('/api/projects'),
  project: (id: number) => request<Project>(`/api/projects/${id}`),
  createProject: (p: NewProject) =>
    request<Project>('/api/projects', { method: 'POST', body: JSON.stringify(p) }),
  updateProject: (id: number, patch: ProjectPatch) =>
    request<Project>(`/api/projects/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteProject: (id: number) => request<Trashed>(`/api/projects/${id}`, { method: 'DELETE' }),
}
