import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { PartyPopper } from 'lucide-react'
import type { Task } from '../lib/api'

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#0ea5e9', '#a855f7']
const PIECES = Array.from({ length: 28 }, (_, i) => ({
  // spread evenly around a half circle, upwards, with some randomness
  angle: -170 + (160 / 27) * i + (Math.random() * 10 - 5),
  distance: 70 + Math.random() * 90,
  color: COLORS[i % COLORS.length],
  delay: Math.random() * 80,
  size: 5 + Math.random() * 4,
  round: i % 3 === 0,
}))

/**
 * "Günü tamamladın": shown for a few seconds when the day's last open task is completed
 * here (not when the page opens on a finished day, nor when tasks are moved away).
 */
export default function Celebration({ date, tasks }: { date: string; tasks: Task[] | undefined }) {
  const prev = useRef<{ date: string; open: number; done: number } | null>(null)
  const [shown, setShown] = useState(0) // a key per celebration, 0 = hidden

  const counted = tasks?.filter((t) => t.status !== 'cancelled') ?? []
  const done = counted.filter((t) => t.status === 'done').length
  const open = counted.length - done

  useEffect(() => {
    if (!tasks) return
    const p = prev.current
    prev.current = { date, open, done }
    if (p && p.date === date && p.open > 0 && open === 0 && done > p.done) setShown(Date.now())
  }, [tasks, date, open, done])

  useEffect(() => {
    if (!shown) return
    const t = setTimeout(() => setShown(0), 4500)
    return () => clearTimeout(t)
  }, [shown])

  if (!shown) return null
  return (
    <div
      key={shown}
      role="status"
      className="celebrate-in relative flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3"
    >
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-7">
        {PIECES.map((p, i) => (
          <span
            key={i}
            className="confetti absolute block"
            style={
              {
                width: p.size,
                height: p.round ? p.size : p.size * 0.45,
                borderRadius: p.round ? '50%' : 1,
                background: p.color,
                animationDelay: `${p.delay}ms`,
                '--x': `${Math.cos((p.angle * Math.PI) / 180) * p.distance}px`,
                '--y': `${Math.sin((p.angle * Math.PI) / 180) * p.distance}px`,
                '--r': `${p.angle * 3}deg`,
              } as CSSProperties
            }
          />
        ))}
      </span>
      <PartyPopper className="size-5 shrink-0 text-emerald-600" />
      <p className="text-sm text-zinc-700">
        <b className="font-semibold text-zinc-900">Günü tamamladın!</b> {done} görevin hepsi bitti. 🎉
      </p>
    </div>
  )
}
