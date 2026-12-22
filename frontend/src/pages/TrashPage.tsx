import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookmarkPlus,
  CalendarDays,
  CircleCheck,
  Folder,
  FolderKanban,
  ListChecks,
  NotebookPen,
  NotebookText,
  RotateCcw,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react'
import Layout from '../components/Layout'
import { ConfirmModal } from '../components/Modal'
import { Button, EmptyState, IconButton, Page, PageHeader, Spinner, cn } from '../components/ui'
import type { TrashItem } from '../lib/api'
import { useDeleteTrash, useProjects, useRestoreTrash, useTrash } from '../lib/hooks'
import { formatShortDate, parseKey } from '../lib/dates'
import { plainText } from '../lib/markdown'
import { STATUS_DOT, STATUS_LABEL } from '../lib/tasks'
import { toast } from '../lib/toast'

const DAY_MS = 24 * 60 * 60 * 1000

/** Deleted tasks, notes, projects and templates, kept for a while and restorable. */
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
          description={`Silinen görev, not, proje ve şablonlar ${days} gün burada kalır; geri getirince eski yerine döner.`}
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
            Sildiğiniz görev, not, proje ve şablonlar {days} gün boyunca burada saklanır ve geri getirilebilir.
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
                  message: target === 'all' ? 'Çöp kutusu boşaltıldı' : `“${titleOf(target)}” kalıcı olarak silindi`,
                }),
            })
          }}
          title={confirm === 'all' ? 'Çöp kutusu boşaltılsın mı?' : 'Kalıcı olarak silinsin mi?'}
          message={
            confirm === 'all'
              ? `${items.length} öğe kalıcı olarak silinecek. Bu geri alınamaz.`
              : `“${confirm ? titleOf(confirm) : ''}” kalıcı olarak silinecek. Bu geri alınamaz.`
          }
          confirmLabel="Kalıcı olarak sil"
        />
      </Page>
    </Layout>
  )
}

const KIND: Record<TrashItem['kind'], { label: string; icon: LucideIcon }> = {
  task: { label: 'Görev', icon: CircleCheck },
  memo: { label: 'Not', icon: NotebookText },
  day_note: { label: 'Günün notu', icon: NotebookPen },
  project: { label: 'Proje', icon: FolderKanban },
  template: { label: 'Şablon', icon: BookmarkPlus },
}

/** What an item is called: its name, or a note's first line. */
function titleOf(it: TrashItem): string {
  switch (it.kind) {
    case 'task':
      return it.task.title
    case 'project':
      return it.project.name
    case 'template':
      return it.template.name
    case 'memo':
    case 'day_note': {
      const body = it.kind === 'memo' ? it.memo.body : it.day_note.body
      const line = body.split('\n').map((l) => plainText(l).trim()).find(Boolean) ?? 'Not'
      return line.length > 80 ? line.slice(0, 79) + '…' : line
    }
  }
}

const day = (key: string | null) => (key ? formatShortDate(parseKey(key)!) : 'Tarihsiz')

/** Where a restored item can be seen, and what to say about it. */
function restored(it: TrashItem): { message: string; to: string } {
  switch (it.kind) {
    case 'task':
      return {
        message: `Geri getirildi: ${it.task.plan_date ? day(it.task.plan_date) : 'Sonra'}`,
        to: it.task.plan_date ? `/gun/${it.task.plan_date}?gorev=${it.task.id}` : `/sonra?gorev=${it.task.id}`,
      }
    case 'memo':
      return { message: 'Not geri getirildi', to: `/notlar/liste?not=${it.memo.id}` }
    case 'day_note':
      return {
        message: `Günün notu geri getirildi: ${day(it.day_note.date)}`,
        to: `/gun/${it.day_note.date}#gunun-notu`,
      }
    case 'project':
      return { message: `“${it.project.name}” projesi geri getirildi`, to: `/projeler/${it.project.id}` }
    case 'template':
      return { message: `“${it.template.name}” şablonu geri getirildi`, to: '/sablonlar' }
  }
}

function TrashRow({ item, days, onDelete }: { item: TrashItem; days: number; onDelete: () => void }) {
  const restore = useRestoreTrash()
  const navigate = useNavigate()
  const deleted = new Date(item.deleted_at)
  const left = Math.max(1, Math.ceil((deleted.getTime() + days * DAY_MS - Date.now()) / DAY_MS))
  const when = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const { label, icon: Icon } = KIND[item.kind]

  return (
    <li className={cn('flex items-center gap-3 px-4 py-3', restore.isPending && 'opacity-50')}>
      <Icon className="size-4 shrink-0 text-zinc-400" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-zinc-800">{titleOf(item)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          <span>{label}</span>
          <Details item={item} />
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
          // By promise: the row may be gone from the list before a mutate() callback would run.
          restore.mutateAsync(item.id).then(
            (it) => {
              const { message, to } = restored(it)
              toast({ message, action: { label: 'Aç', onClick: () => navigate(to) } })
            },
            () => {}, // shown by the mutation cache
          )
        }
      >
        Geri getir
      </Button>
      <IconButton icon={X} label="Kalıcı olarak sil" onClick={onDelete} />
    </li>
  )
}

/** What tells an item apart from others of its kind. */
function Details({ item }: { item: TrashItem }) {
  const { data: projects } = useProjects()
  const inProject = (id: number | null) => {
    const p = projects?.find((x) => x.id === id)
    return (
      p && (
        <Detail icon={<Folder className="size-3" style={{ color: p.color }} />}>{p.name}</Detail>
      )
    )
  }
  const onDay = (key: string | null) => <Detail icon={<CalendarDays className="size-3" />}>{day(key)}</Detail>

  switch (item.kind) {
    case 'task': {
      const t = item.task
      return (
        <>
          <Detail icon={<span className={cn('size-1.5 rounded-full', STATUS_DOT[t.status])} />}>
            {STATUS_LABEL[t.status]}
          </Detail>
          {onDay(t.plan_date)}
          {inProject(t.project_id)}
          {t.subtasks_total > 0 && (
            <Detail icon={<ListChecks className="size-3" />}>
              {t.subtasks_done}/{t.subtasks_total}
            </Detail>
          )}
        </>
      )
    }
    case 'memo':
      return (
        <>
          {onDay(item.memo.date)}
          {inProject(item.memo.project_id)}
        </>
      )
    case 'day_note':
      return onDay(item.day_note.date)
    case 'project': {
      const p = item.project
      const parts = [
        p.tasks.length > 0 && `${p.tasks.length} görev`,
        p.memos.length > 0 && `${p.memos.length} not`,
        p.topics.length > 0 && `${p.topics.length} başlık`,
      ].filter(Boolean)
      return parts.length > 0 ? <span title="Geri getirince yeniden bağlanır">{parts.join(', ')}</span> : null
    }
    case 'template':
      return inProject(item.template.project_id) ?? null
  }
}

function Detail({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      {icon}
      {children}
    </span>
  )
}
