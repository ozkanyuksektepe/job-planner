import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { qk } from '../lib/hooks'
import { todayKey } from '../lib/dates'
import { isClosed } from '../lib/tasks'
import { firedReminders, notificationsState, saveFiredReminders } from '../lib/reminders'
import { toast } from '../lib/toast'

/** How late a reminder may still fire (e.g. the app was opened just after the time). */
const GRACE_MIN = 10

/** Watches today's timed tasks and reminds of each when its time comes; mount once. */
export default function Reminders() {
  const [today, setToday] = useState(todayKey)
  const [now, setNow] = useState(() => new Date())
  // Same list as the day page, refreshed every minute so tasks added elsewhere are seen too.
  const { data: tasks } = useQuery({
    queryKey: qk.tasks({ date: today }),
    queryFn: () => api.tasks({ date: today }),
    refetchInterval: 60_000,
  })
  const navigate = useNavigate()

  useEffect(() => {
    const tick = () => {
      setNow(new Date())
      setToday(todayKey())
    }
    const id = setInterval(tick, 20_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!tasks) return
    const minutes = now.getHours() * 60 + now.getMinutes()
    const fired = firedReminders(today)
    let changed = false
    for (const t of tasks) {
      if (!t.plan_time || isClosed(t.status)) continue
      const [h, m] = t.plan_time.split(':').map(Number)
      const late = minutes - (h * 60 + m)
      const key = `${t.id}@${today}@${t.plan_time}`
      if (late < 0 || late > GRACE_MIN || fired.has(key)) continue
      fired.add(key)
      changed = true
      toast({ message: `⏰ ${t.plan_time} · ${t.title}`, duration: 30_000 })
      if (notificationsState() === 'granted' && document.visibilityState !== 'visible') {
        const n = new Notification(`${t.plan_time} · ${t.title}`, {
          body: 'jobPlanner hatırlatıcısı',
          tag: key,
        })
        n.onclick = () => {
          window.focus()
          navigate(`/gun/${today}`)
          n.close()
        }
      }
    }
    if (changed) saveFiredReminders(today, fired)
  }, [tasks, now, today, navigate])

  return null
}
