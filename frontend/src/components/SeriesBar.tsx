import { CopyCheck } from 'lucide-react'
import type { SeriesField, Task } from '../lib/api'
import { useApplyToSeries, useProject, useSeriesState } from '../lib/hooks'
import { isClosed } from '../lib/tasks'
import { toast } from '../lib/toast'
import { Button } from './ui'

const FIELD: Record<SeriesField, string> = {
  title: 'başlık',
  description: 'açıklama',
  subtasks: 'alt adımlar',
  tags: 'etiketler',
  priority: 'öncelik',
  project_id: 'proje',
  plan_time: 'saat',
  estimate_minutes: 'süre',
}

/**
 * Edits to an occurrence stay in it; when it differs from its series, this offers to make the
 * later ones the same. Also says when the series is paused by an archived project.
 */
export default function SeriesBar({ task }: { task: Task }) {
  const shown = task.repeat != null && task.plan_date != null && !isClosed(task.status)
  const { data } = useSeriesState(task.id, shown)
  const { data: project } = useProject(task.project_id ?? 0)
  const apply = useApplyToSeries()
  if (!shown) return null
  const changed = data?.changed ?? []

  return (
    <>
      {project?.archived && (
        <p className="text-xs text-zinc-500">Projesi arşivde olduğu için yeni tekrarlar eklenmiyor.</p>
      )}
      {changed.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
          <p className="min-w-0 text-xs text-zinc-600">
            Yalnızca bu görevde farklı:{' '}
            <span className="font-medium text-zinc-900">{changed.map((f) => FIELD[f]).join(', ')}</span>
          </p>
          <Button
            size="sm"
            icon={CopyCheck}
            disabled={apply.isPending}
            title="Bu görevden sonraki, başlanmamış tekrarları da günceller. Onlarda ayrıca değiştirdikleriniz olduğu gibi kalır."
            onClick={() =>
              apply.mutate(task.id, {
                onSuccess: ({ updated }) =>
                  toast({
                    message:
                      updated > 0 ? `Sonraki ${updated} göreve de uygulandı` : 'Bundan sonraki tekrarlara uygulanacak',
                  }),
              })
            }
          >
            Sonrakilere de uygula
          </Button>
        </div>
      )}
    </>
  )
}
