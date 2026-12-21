import type { Project } from './api'
import { parseKey } from './dates'

/** Days from one local YYYY-MM-DD to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const a = parseKey(from)!
  const b = parseKey(to)!
  return Math.round((b.getTime() - a.getTime()) / 86_400_000)
}

/** How many days before the due date a project counts as "due soon". */
export const DUE_SOON_DAYS = 7

export type DueTone = 'done' | 'late' | 'soon' | 'later'

/** Where a project stands against its due date, or null when it has none. */
export function dueInfo(p: Project, today: string): { days: number; tone: DueTone; text: string } | null {
  if (!p.due_date) return null
  const days = daysBetween(today, p.due_date)
  const finished = p.stats.total > 0 && p.stats.done === p.stats.total
  if (finished) return { days, tone: 'done', text: 'tamamlandı' }
  if (days < 0) return { days, tone: 'late', text: `${-days} gün gecikti` }
  if (days === 0) return { days, tone: 'late', text: 'bugün' }
  if (days === 1) return { days, tone: 'soon', text: 'yarın' }
  return { days, tone: days <= DUE_SOON_DAYS ? 'soon' : 'later', text: `${days} gün kaldı` }
}

/** Active projects with unfinished work due within a week of today (or already late), soonest first. */
export function dueSoon(projects: Project[] | undefined, today: string): Project[] {
  return (projects ?? [])
    .filter((p) => {
      const info = !p.archived && dueInfo(p, today)
      return info && (info.tone === 'late' || info.tone === 'soon')
    })
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
}
