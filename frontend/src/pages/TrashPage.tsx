import { useState } from 'react'
import { CalendarDays, Folder, ListChecks, RotateCcw, Trash2, X } from 'lucide-react'
import Layout from '../components/Layout'
import { ConfirmModal } from '../components/Modal'
import { Button, EmptyState, IconButton, Page, PageHeader, Spinner, cn } from '../components/ui'
import type { TrashItem } from '../lib/api'
import { useDeleteTrash, useProjects, useRestoreTrash, useTrash } from '../lib/hooks'
import { formatShortDate, parseKey } from '../lib/dates'
import { STATUS_DOT, STATUS_LABEL } from '../lib/tasks'
import { toast } from '../lib/toast'

const DAY_MS = 24 * 60 * 60 * 1000

/** Deleted tasks, kept for a while and restorable. */
export default function TrashPage() {
  const { data, isPending } = useTrash()
  const del = useDeleteTrash()
  const [confirm, setConfirm] = useState<'all' | TrashItem | null>(null)
  const items = data?.items ?? []
  const days = data?.days ?? 30

  return (
    <Layout active="trash">
      <Page>
        <PageHeader
          title="Çöp kutusu"
          description={`Silinen görevler ${days} gün burada kalır; geri getirince günü, projesi ve alt adımlarıyla eski yerine döner.`}
          actions={
            items.length > 0 && (
              <Button variant="danger-ghost" icon={Trash2} onClick={() => setConfirm('all')}>
                Çöp kutusunu boşalt
              </Button>
            )
          }
        />

        {isPending ? (
          <Spinner />
        ) : items.length === 0 ? (
          <EmptyState icon={Trash2} title="Çöp kutusu boş">
            Sildiğiniz görevler {days} gün boyunca burada saklanır ve geri getirilebilir.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-card">
            {items.map((it) => (
              <TrashRow key={it.id} item={it} days={days} onDelete={() => setConfirm(it)} />
            ))}
          </ul>
        )}

        <ConfirmModal
          open={confirm != null}
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            const target = confirm
            setConfirm(null)
            if (!target) return
            del.mutate(target === 'all' ? null : target.id, {
              onSuccess: () =>
                toast({
                  message: target === 'all' ? 'Çöp kutusu boşaltıldı' : `“${target.task.title}” kalıcı olarak silindi`,
                }),
            })
          }}
          title={confirm === 'all' ? 'Çöp kutusu boşaltılsın mı?' : 'Kalıcı olarak silinsin mi?'}
          message={
            confirm === 'all'
              ? `${items.length} görev kalıcı olarak silinecek. Bu geri alınamaz.`
              : `“${confirm?.task.title ?? ''}” kalıcı olarak silinecek. Bu geri alınamaz.`
          }
          confirmLabel="Kalıcı olarak sil"
        />
      </Page>
    </Layout>
  )
}

function TrashRow({ item, days, onDelete }: { item: TrashItem; days: number; onDelete: () => void }) {
  const restore = useRestoreTrash()
  const { data: projects } = useProjects()
  const t = item.task
  const project = projects?.find((p) => p.id === t.project_id)
  const deleted = new Date(item.deleted_at)
  const left = Math.max(1, Math.ceil((deleted.getTime() + days * DAY_MS - Date.now()) / DAY_MS))
  const when = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

  return (
    <li className={cn('flex items-center gap-3 px-4 py-3', restore.isPending && 'opacity-50')}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-800">{t.title}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-1.5 rounded-full', STATUS_DOT[t.status])} />
            {STATUS_LABEL[t.status]}
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3" />
            {t.plan_date ? formatShortDate(parseKey(t.plan_date)!) : 'Tarihsiz'}
          </span>
          {project && (
            <span className="inline-flex items-center gap-1">
              <Folder className="size-3" style={{ color: project.color }} />
              {project.name}
            </span>
          )}
          {t.subtasks_total > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <ListChecks className="size-3" />
              {t.subtasks_done}/{t.subtasks_total}
            </span>
          )}
          <span className="text-zinc-400" title={`Silindi: ${when.format(deleted)}`}>
            {when.format(deleted)} silindi · {left} gün kaldı
          </span>
        </p>
      </div>
      <Button
        size="sm"
        icon={RotateCcw}
        disabled={restore.isPending}
        onClick={() =>
          restore.mutate(item.id, {
            onSuccess: (task) =>
              toast({
                message: `Geri getirildi: ${task.plan_date ? formatShortDate(parseKey(task.plan_date)!) : 'Sonra'}`,
              }),
          })
        }
      >
        Geri getir
      </Button>
      <IconButton icon={X} label="Kalıcı olarak sil" onClick={onDelete} />
    </li>
  )
}
