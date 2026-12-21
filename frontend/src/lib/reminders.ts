// Reminders for tasks with a time: while the app is open, a task's time coming round
// shows a toast and, when allowed, a desktop notification. Each one fires once.

export type NotifyState = 'default' | 'granted' | 'denied' | 'unsupported'

export function notificationsState(): NotifyState {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

export async function requestNotifications(): Promise<NotifyState> {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.requestPermission()
}

const FIRED_KEY = 'jobplanner.reminded'

/** Keys (task id, day, time) already reminded of today, so a reload does not repeat them. */
export function firedReminders(today: string): Set<string> {
  try {
    const s = JSON.parse(localStorage.getItem(FIRED_KEY) ?? 'null') as { day: string; keys: string[] } | null
    return new Set(s?.day === today ? s.keys : [])
  } catch {
    return new Set()
  }
}

export function saveFiredReminders(today: string, keys: Set<string>) {
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify({ day: today, keys: [...keys] }))
  } catch {
    // storage unavailable: a reload may remind again
  }
}
