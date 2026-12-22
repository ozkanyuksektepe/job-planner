import type { Task } from './api'

// Where tasks go on the day's timeline. Times are minutes from midnight.

export const DAY = 24 * 60
/** Times are picked in steps of this many minutes when dragging. */
export const STEP = 15
/** How long a task without an estimate is drawn. */
export const DEFAULT_LENGTH = 30
/** Shorter tasks are drawn this long, so that their title can be read. */
const MIN_LENGTH = 25

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export const toTime = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export type Placed = {
  task: Task
  start: number
  /** End as drawn, at most midnight. */
  end: number
  /** Tasks that overlap stand side by side: this one's place among `lanes`. */
  lane: number
  lanes: number
}

/** Places the tasks that have a time, in time order. */
export function placeTasks(tasks: Task[]): Placed[] {
  const items: Placed[] = tasks
    .filter((t) => t.plan_time)
    .map((task) => {
      const start = toMinutes(task.plan_time!)
      const length = Math.max(MIN_LENGTH, task.estimate_minutes ?? DEFAULT_LENGTH)
      return { task, start, end: Math.min(DAY, start + length), lane: 0, lanes: 1 }
    })
    .sort((a, b) => a.start - b.start || b.end - a.end || a.task.id - b.task.id)

  // A group is a run of tasks linked by overlaps; its tasks share the width equally.
  let group: Placed[] = []
  let laneEnds: number[] = []
  const close = () => {
    for (const p of group) p.lanes = laneEnds.length
    group = []
    laneEnds = []
  }
  for (const p of items) {
    if (laneEnds.every((end) => end <= p.start)) close()
    const free = laneEnds.findIndex((end) => end <= p.start)
    p.lane = free >= 0 ? free : laneEnds.length
    laneEnds[p.lane] = p.end
    group.push(p)
  }
  close()
  return items
}

/** The hours to draw: the working day, stretched to whole hours around the tasks and `now`. */
export function hourRange(placed: Placed[], now: number | null): [from: number, to: number] {
  const starts = placed.map((p) => p.start)
  const ends = placed.map((p) => p.end)
  if (now != null) {
    starts.push(now)
    ends.push(now)
  }
  return [
    Math.min(8, ...starts.map((m) => Math.floor(m / 60))),
    Math.min(24, Math.max(19, ...ends.map((m) => Math.ceil(m / 60)))),
  ]
}

/** The nearest step, within [from, to). */
export function snapStart(min: number, from: number, to: number): number {
  return Math.max(from, Math.min(to - STEP, Math.round(min / STEP) * STEP))
}

/** A task's length when its end is dragged to `end`: whole steps, at least one, not past midnight. */
export function snapLength(start: number, end: number): number {
  const length = Math.round((end - start) / STEP) * STEP
  return Math.max(STEP, Math.min(length, Math.floor((DAY - start) / STEP) * STEP || STEP))
}
