import type { Task } from './api'

// Time of day and estimated duration of tasks.

/** Durations offered in the editor, in minutes. */
export const ESTIMATES = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480]

/** 45 → "45 dk", 60 → "1 sa", 90 → "1 sa 30 dk". */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} dk`
  return m ? `${h} sa ${m} dk` : `${h} sa`
}

/** Compact form for tight spots: 45 → "45 dk", 330 → "5,5 sa", 120 → "2 sa". */
export function formatHours(min: number): string {
  if (min < 60) return `${min} dk`
  return `${(Math.round((min / 60) * 10) / 10).toLocaleString('tr-TR')} sa`
}

/** Sum of the estimates of the given tasks (those without one count as 0). */
export function totalEstimate(tasks: Task[]): number {
  return tasks.reduce((sum, t) => sum + (t.estimate_minutes ?? 0), 0)
}

/** Default length of a working day, in minutes; changeable on the day page. */
export const DEFAULT_CAPACITY = 8 * 60
const CAPACITY_KEY = 'jobplanner.dayCapacity'

export function readCapacity(): number {
  try {
    const v = Number(localStorage.getItem(CAPACITY_KEY))
    return v > 0 && v <= 24 * 60 ? v : DEFAULT_CAPACITY
  } catch {
    return DEFAULT_CAPACITY
  }
}

export function saveCapacity(min: number) {
  try {
    localStorage.setItem(CAPACITY_KEY, String(min))
  } catch {
    // storage unavailable: lasts until reload
  }
}

/** Tasks with a time first (by time), then the rest in their own order. */
export function byTime(tasks: Task[]): Task[] {
  const timed = tasks.filter((t) => t.plan_time).sort((a, b) => a.plan_time!.localeCompare(b.plan_time!))
  return [...timed, ...tasks.filter((t) => !t.plan_time)]
}
