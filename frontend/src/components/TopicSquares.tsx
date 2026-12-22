import { Link } from 'react-router-dom'
import { Folder } from 'lucide-react'
import type { Project } from '../lib/api'
import { formatLongDate, parseKey } from '../lib/dates'
import { topicHref, type TopicInfo } from '../lib/notes'

export const NOTE_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3'

/** A square per topic; opens the topic's notes. */
export default function TopicSquares({
  topics,
  projects,
  showProject,
}: {
  topics: TopicInfo[]
  projects: Project[]
  showProject?: boolean
}) {
  return (
    <ul className={NOTE_GRID}>
      {topics.map(({ topic, count, last }) => {
        const project = projects.find((p) => p.id === topic.project_id)
        return (
          <li key={topic.id}>
            <Link
              to={topicHref(topic)}
              className="flex aspect-square flex-col gap-2.5 overflow-hidden rounded-xl border border-zinc-200/80 bg-white p-4 shadow-card transition hover:border-zinc-300 hover:shadow-pop"
            >
              <Folder className="size-6 shrink-0" style={{ color: project?.color }} fill="currentColor" fillOpacity={0.2} />
              <span className="line-clamp-3 text-sm font-semibold break-words text-zinc-900">{topic.name}</span>
              <span className="mt-auto space-y-0.5 text-[11px] text-zinc-400">
                <span className="block font-medium text-zinc-500">{count} not</span>
                <span className="block truncate">
                  {showProject && project ? project.name : count > 0 ? formatLongDate(parseKey(last)!) : 'Henüz boş'}
                </span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
