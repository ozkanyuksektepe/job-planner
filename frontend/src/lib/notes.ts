// The notes page and the note list show both kinds of note as one sortable list.

import { useState } from 'react'
import type { DayNote, Memo, Project } from './api'
import { useMemos, useNotes, useProjects } from './hooks'

export type NoteEntry = { date: string; memo: Memo; day?: undefined } | { date: string; memo?: undefined; day: DayNote }

export type NoteSort = 'new' | 'old' | 'project'

export const NOTE_SORTS: { value: NoteSort; label: string }[] = [
  { value: 'new', label: 'Yeniden eskiye' },
  { value: 'old', label: 'Eskiden yeniye' },
  { value: 'project', label: 'Projeye göre' },
]

const SORT_KEY = 'jobplanner.noteSort'

/** The chosen order, remembered and shared by both pages. */
export function useNoteSort() {
  const [sort, setSort] = useState<NoteSort>(() => {
    const saved = localStorage.getItem(SORT_KEY)
    return NOTE_SORTS.some((s) => s.value === saved) ? (saved as NoteSort) : 'new'
  })
  return [
    sort,
    (s: NoteSort) => {
      localStorage.setItem(SORT_KEY, s)
      setSort(s)
    },
  ] as const
}

/** Newest first: by day, then the added notes (latest first) before the day's own note. */
const newestFirst = (a: NoteEntry, b: NoteEntry) =>
  b.date.localeCompare(a.date) || (b.memo?.id ?? 0) - (a.memo?.id ?? 0)

export function sortNotes(entries: NoteEntry[], sort: NoteSort, projects: Project[]): NoteEntry[] {
  const list = [...entries].sort(newestFirst)
  if (sort === 'old') return list.reverse()
  if (sort === 'new') return list
  const names = new Map(projects.map((p) => [p.id, p.name]))
  const name = (e: NoteEntry) => (e.memo?.project_id != null ? names.get(e.memo.project_id) : undefined)
  // Projects by name, notes without one last; newest first inside each (sort is stable).
  return list.sort((a, b) => {
    const [x, y] = [name(a), name(b)]
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined)
    return x.localeCompare(y, 'tr') || a.memo!.project_id! - b.memo!.project_id!
  })
}

/** All notes, unsorted; undefined while loading. */
export function useNoteEntries(): { entries: NoteEntry[] | undefined; projects: Project[] } {
  const { data: notes } = useNotes()
  const { data: memos } = useMemos()
  const { data: projects } = useProjects()
  const entries: NoteEntry[] | undefined =
    notes && memos && projects
      ? [...memos.map((memo) => ({ date: memo.date, memo })), ...notes.map((day) => ({ date: day.date, day }))]
      : undefined
  return { entries, projects: projects ?? [] }
}
