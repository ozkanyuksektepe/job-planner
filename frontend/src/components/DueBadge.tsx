import { Flag } from 'lucide-react'
import type { Project } from '../lib/api'
import { parseKey, todayKey } from '../lib/dates'
import { dueInfo, type DueTone } from '../lib/projects'
import { cn } from './ui'

const dayMonth = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' })
const dayMonthYear = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })

/** "24 Ara", or "20 Oca 2027" outside the current year. */
function dueDate(key: string): string {
  const d = parseKey(key)!
  return (d.getFullYear() === new Date().getFullYear() ? dayMonth : dayMonthYear).format(d)
}

const TONE: Record<DueTone, string> = {
  done: 'bg-emerald-50 text-emerald-700',
  late: 'bg-rose-50 text-rose-700',
  soon: 'bg-amber-50 text-amber-700',
  later: 'bg-zinc-100 text-zinc-600',
}

/** "Teslim 20 Oca · 30 gün kaldı", amber within a week, red when due today or late. */
export default function DueBadge({
  project,
  compact,
  className,
}: {
  project: Project
  /** Without the word "Teslim" (the flag says it), for narrow cards. */
  compact?: boolean
  className?: string
}) {
  const info = dueInfo(project, todayKey())
  if (!info) return null
  return (
    <span
      title={`Teslim tarihi: ${dueDate(project.due_date!)} (${info.text})`}
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE[info.tone],
        className,
      )}
    >
      <Flag className="size-3 shrink-0" />
      <span className="truncate">
        {compact ? '' : 'Teslim '}
        {dueDate(project.due_date!)} <span className="opacity-70">· {info.text}</span>
      </span>
    </span>
  )
}
