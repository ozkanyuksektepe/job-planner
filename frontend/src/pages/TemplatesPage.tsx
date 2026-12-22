import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarOff, Clock, CopyPlus, Flag, Hourglass, LayoutTemplate, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import Layout from '../components/Layout'
import { ConfirmModal } from '../components/Modal'
import TemplateDialog from '../components/TemplateDialog'
import { taskHref } from '../components/CommandPalette'
import { Button, EmptyState, IconButton, Page, PageHeader, Spinner, cn } from '../components/ui'
import type { Template } from '../lib/api'
import { useApplyTemplate, useDeleteTemplate, useProjects, useTemplates } from '../lib/hooks'
import { todayKey } from '../lib/dates'
import { plainText } from '../lib/markdown'
import { PRIORITY_COLOR, PRIORITY_LABEL } from '../lib/tasks'
import { formatDuration } from '../lib/time'
import { toast } from '../lib/toast'

/** Task templates: ready tasks with their checklist, added to a day in one step. */
export default function TemplatesPage() {
  const { data: templates, isPending } = useTemplates()
  const del = useDeleteTemplate()
  const [editing, setEditing] = useState<Template | 'new' | null>(null)
  const [confirm, setConfirm] = useState<Template | null>(null)

  return (
    <Layout active="templates">
      <Page>
        <PageHeader
          title="Şablonlar"
          description={
            <>
              Sık eklediğiniz görevler, alt adımlarıyla. Buradan ya da hızlı eklemede{' '}
              <span className="rounded bg-zinc-100 px-1 font-medium text-zinc-600">+şablon</span> yazarak ekleyin; bir
              görevi düzenleyicideki “Şablon olarak kaydet” ile de şablona çevirebilirsiniz.
            </>
          }
          actions={
            <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
              Yeni şablon
            </Button>
          }
        />

        {isPending ? (
          <Spinner />
        ) : !templates?.length ? (
          <EmptyState
            icon={LayoutTemplate}
            title="Henüz şablon yok"
            action={
              <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                İlk şablonu oluştur
              </Button>
            }
          >
            Haftalık rapor, fatura, toplantı hazırlığı gibi tekrar tekrar eklediğiniz görevleri şablon yapın.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-card">
            {templates.map((t) => (
              <TemplateRow key={t.id} template={t} onEdit={() => setEditing(t)} onDelete={() => setConfirm(t)} />
            ))}
          </ul>
        )}

        <TemplateDialog
          open={editing != null}
          onClose={() => setEditing(null)}
          template={editing === 'new' || editing == null ? undefined : editing}
          key={editing === 'new' ? 'new' : (editing?.id ?? 'none')}
        />
        <ConfirmModal
          open={confirm != null}
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            const t = confirm
            setConfirm(null)
            if (t) del.mutate({ id: t.id, message: `“${t.name}” şablonu çöp kutusuna taşındı` })
          }}
          title="Şablon silinsin mi?"
          message={`“${confirm?.name ?? ''}” şablonu çöp kutusuna taşınır; 30 gün içinde geri getirebilirsiniz. Ondan eklenmiş görevler kalır.`}
          confirmLabel="Sil"
        />
      </Page>
    </Layout>
  )
}

function TemplateRow({ template: t, onEdit, onDelete }: { template: Template; onEdit: () => void; onDelete: () => void }) {
  const { data: projects } = useProjects()
  const apply = useApplyTemplate()
  const navigate = useNavigate()
  const project = projects?.find((p) => p.id === t.project_id)

  const add = (planDate: string | null) =>
    apply.mutate(
      { id: t.id, input: { plan_date: planDate } },
      {
        onSuccess: (task) =>
          toast({
            message: planDate ? `Bugüne eklendi: ${task.title}` : `Sonraya eklendi: ${task.title}`,
            action: { label: 'Aç', onClick: () => navigate(taskHref(task)) },
          }),
      },
    )

  const desc = plainText(t.description)
  return (
    <li className="group flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-sm font-medium text-zinc-900">{t.name}</span>
          <span className="shrink-0 text-xs text-zinc-400">+{t.name.toLocaleLowerCase('tr-TR').replace(/\s+/g, '')}</span>
        </div>
        {t.name !== t.title && <div className="truncate text-sm text-zinc-600">{t.title}</div>}
        {desc && <div className="mt-0.5 truncate text-xs text-zinc-500">{desc}</div>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
          {project && (
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ backgroundColor: project.color }} />
              {project.name}
            </span>
          )}
          {t.priority > 0 && (
            <span className="flex items-center gap-1">
              <Flag className={cn('size-3 fill-current', PRIORITY_COLOR[t.priority])} />
              {PRIORITY_LABEL[t.priority]}
            </span>
          )}
          {t.plan_time && (
            <span className="flex items-center gap-1">
              <Clock className="size-3" />
              {t.plan_time}
            </span>
          )}
          {t.estimate_minutes && (
            <span className="flex items-center gap-1">
              <Hourglass className="size-3" />
              {formatDuration(t.estimate_minutes)}
            </span>
          )}
          {t.tags.map((tag) => (
            <span key={tag} className="rounded bg-zinc-100 px-1.5 text-zinc-600">
              @{tag}
            </span>
          ))}
          {t.subtasks.length > 0 && (
            <span className="flex items-center gap-1" title={t.subtasks.join('\n')}>
              <ListChecks className="size-3" />
              {t.subtasks.length} alt adım
            </span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button size="sm" icon={CopyPlus} disabled={apply.isPending} onClick={() => add(todayKey())}>
          Bugüne ekle
        </Button>
        <IconButton icon={CalendarOff} label="Sonraya (tarihsiz) ekle" onClick={() => add(null)} />
        <IconButton icon={Pencil} label="Düzenle" onClick={onEdit} />
        <IconButton icon={Trash2} label="Sil" onClick={onDelete} />
      </div>
    </li>
  )
}
