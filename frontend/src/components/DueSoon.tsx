import { Flag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useProjects } from '../lib/hooks'
import { dueInfo, dueSoon } from '../lib/projects'
import { cn } from './ui'

/** On today's page: projects with open work due within a week (or already late). */
export default function DueSoon({ today }: { today: string }) {
  const { data: projects } = useProjects()
  const list = dueSoon(projects, today)
  if (list.length === 0) return null
  return (
    <section aria-label="Teslimi yaklaşan projeler" className="flex flex-wrap items-center gap-2">
      <span className="mr-1 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
        <Flag className="size-3.5" />
        Teslim yaklaşıyor
      </span>
      {list.map((p) => {
        const info = dueInfo(p, today)!
        const open = p.stats.draft + p.stats.open
        return (
          <Link
            key={p.id}
            to={`/projeler/${p.id}`}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200/80 bg-white py-1 pr-2.5 pl-2 text-[13px] shadow-card transition hover:border-zinc-300"
          >
            <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="font-medium text-zinc-800">{p.name}</span>
            <span className={cn('text-xs font-medium', info.tone === 'late' ? 'text-rose-600' : 'text-amber-600')}>
              {info.days === 0 ? 'bugün teslim' : info.text}
            </span>
            {open > 0 && <span className="text-xs text-zinc-400">· {open} açık</span>}
          </Link>
        )
      })}
    </section>
  )
}
