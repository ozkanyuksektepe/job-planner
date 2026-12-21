import { useState } from 'react'
import { Bell, Hourglass } from 'lucide-react'
import type { Task } from '../lib/api'
import { isClosed } from '../lib/tasks'
import { formatDuration, readCapacity, saveCapacity, totalEstimate } from '../lib/time'
import { notificationsState, requestNotifications } from '../lib/reminders'
import { cn } from './ui'

const CAPACITIES = [4, 5, 6, 7, 8, 9, 10, 12].map((h) => h * 60)

/**
 * The day's planned time: estimates of its open tasks against the length of the working day
 * (changeable, remembered). Shown when at least one open task has an estimate.
 */
export default function DayLoad({ tasks, isToday }: { tasks: Task[]; isToday: boolean }) {
  const [capacity, setCapacity] = useState(readCapacity)
  const open = tasks.filter((t) => !isClosed(t.status))
  const planned = totalEstimate(open)
  const unestimated = open.filter((t) => t.estimate_minutes == null).length
  const timedToday = isToday && open.some((t) => t.plan_time)
  if (planned === 0 && !timedToday) return null

  const over = planned - capacity
  const pct = Math.min(100, Math.round((planned / capacity) * 100))

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
      {planned > 0 && (
        <>
          <span className={cn('inline-flex items-center gap-1.5', over > 0 ? 'text-rose-600' : 'text-zinc-500')}>
            <Hourglass className="size-3.5" />
            <span className={cn('font-semibold tabular-nums', over > 0 ? 'text-rose-600' : 'text-zinc-900')}>
              {formatDuration(planned)}
            </span>
            {over > 0 ? `planlandı, günden ${formatDuration(over)} fazla` : 'planlandı'}
          </span>
          <span className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
            <span
              className={cn('block h-full rounded-full', over > 0 ? 'bg-rose-500' : pct >= 85 ? 'bg-amber-400' : 'bg-zinc-400')}
              style={{ width: `${pct}%` }}
            />
          </span>
          <label className="inline-flex items-center gap-1 text-xs text-zinc-400">
            Gün:
            <select
              value={capacity}
              onChange={(e) => {
                const v = Number(e.target.value)
                setCapacity(v)
                saveCapacity(v)
              }}
              className="cursor-pointer rounded bg-transparent text-xs text-zinc-500 outline-none hover:text-zinc-800"
              aria-label="Günlük çalışma süresi"
            >
              {[...new Set([...CAPACITIES, capacity])]
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {formatDuration(m)}
                  </option>
                ))}
            </select>
          </label>
          {unestimated > 0 && (
            <span className="text-xs text-zinc-400">· {unestimated} görevin süresi yok</span>
          )}
        </>
      )}
      {timedToday && <NotifyButton />}
    </div>
  )
}

/** Asks for browser notifications once there is something to be reminded of. */
function NotifyButton() {
  const [state, setState] = useState(notificationsState)
  if (state !== 'default') return null
  return (
    <button
      onClick={async () => setState(await requestNotifications())}
      className="ml-auto inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-accent-600 hover:bg-accent-50"
      title="Saati gelen görevler için masaüstü bildirimi"
    >
      <Bell className="size-3.5" />
      Saat gelince bildir
    </button>
  )
}
