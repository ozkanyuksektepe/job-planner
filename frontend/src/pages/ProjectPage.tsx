import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArchiveRestore, ChevronRight, FolderSearch, ListTodo, NotebookText, Pencil, Plus, Trash2 } from 'lucide-react'
import DueBadge from '../components/DueBadge'
import Layout from '../components/Layout'
import { ConfirmModal } from '../components/Modal'
import Progress from '../components/Progress'
import ProjectDialog from '../components/ProjectDialog'
import QuickAdd, { QUICK_ADD_ID } from '../components/QuickAdd'
import { SelectionProvider } from '../components/Selection'
import TaskBoard, { TaskViewSwitch, boardColumns, useTaskView } from '../components/TaskBoard'
import { TaskCursorProvider } from '../components/TaskCursor'
import TaskSection from '../components/TaskSection'
import { Button, buttonClass, Columns, EmptyState, IconButton, Page, PageHeader, Spinner } from '../components/ui'
import { useDeleteProject, useMemos, useProject, useTasks, useUpdateProject } from '../lib/hooks'
import { isClosed } from '../lib/tasks'
import { toast } from '../lib/toast'

export default function ProjectPage() {
  const id = Number(useParams().id)
  const { data: project, isPending } = useProject(id)
  const { data: tasks } = useTasks({ project_id: id })
  const { data: memos } = useMemos()
  const noteCount = memos?.filter((m) => m.project_id === id).length ?? 0
  const update = useUpdateProject()
  const del = useDeleteProject()
  const navigate = useNavigate()

  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (tid: number) => setExpanded((cur) => (cur === tid ? null : tid))

  // The last view used, shared by all projects.
  const [view, setView] = useTaskView('jobplanner.projectView')
  const [boardOpen, setBoardOpen] = useState<number | null>(null)

  // Archiving is a toggle, so the toast can offer to flip it back.
  const setArchived = (archived: boolean) => {
    const flip = (to: boolean) =>
      update.mutate(
        { id, patch: { archived: to } },
        { onError: (e) => toast({ message: `Proje ${to ? 'arşivlenemedi' : 'arşivden çıkarılamadı'}: ${e.message}` }) },
      )
    flip(archived)
    toast({ message: archived ? 'Proje arşivlendi' : 'Proje arşivden çıkarıldı', undo: () => flip(!archived) })
  }

  if (!project) {
    return (
      <Layout active="projects">
        <Page>
          {isPending ? (
            <Spinner />
          ) : (
            <EmptyState
              icon={FolderSearch}
              title="Proje bulunamadı"
              action={
                <Link to="/projeler" className={buttonClass('secondary', 'md')}>
                  Projelere dön
                </Link>
              }
            >
              Silinmiş ya da hiç var olmamış olabilir.
            </EmptyState>
          )}
        </Page>
      </Layout>
    )
  }

  const list = tasks ?? []
  const drafts = list.filter((t) => t.status === 'draft')
  const active = list.filter((t) => t.status === 'approved' || t.status === 'in_progress')
  const closed = list.filter((t) => isClosed(t.status))
  const cancelled = list.filter((t) => t.status === 'cancelled')
  const board = view === 'board'
  // In the order shown, so a Shift-click picks what lies between.
  const shown = board
    ? [...boardColumns(list).flatMap((c) => c.tasks), ...cancelled]
    : [...drafts, ...active, ...closed]

  return (
    <Layout active={project.archived ? 'projects' : project.id}>
      <Page split={board || closed.length > 0}>
        <PageHeader
          eyebrow={
            <span className="flex items-center gap-1">
              <Link to="/projeler" className="hover:text-zinc-900">
                Projeler
              </Link>
              {project.archived && (
                <>
                  <ChevronRight className="size-3.5 text-zinc-300" />
                  <span className="text-zinc-400">Arşiv</span>
                </>
              )}
            </span>
          }
          title={
            <span className="flex items-center gap-3">
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-on-color"
                style={{ backgroundColor: project.color }}
                aria-hidden
              >
                {project.name.trim().charAt(0).toLocaleUpperCase('tr')}
              </span>
              <span className="min-w-0 break-words">{project.name}</span>
            </span>
          }
          description={
            project.description || project.due_date ? (
              <span className="flex flex-col items-start gap-2.5">
                {project.description && <span className="whitespace-pre-line">{project.description}</span>}
                <DueBadge project={project} />
              </span>
            ) : undefined
          }
          actions={
            <>
              <TaskViewSwitch view={view} onChange={setView} />
              <Link to={`/notlar/liste?proje=${project.id}`} className={buttonClass('secondary', 'md')}>
                <NotebookText className="size-4" />
                Notlar
                {noteCount > 0 && <span className="text-zinc-400 tabular-nums">{noteCount}</span>}
              </Link>
              <Button icon={Pencil} onClick={() => setEditing(true)}>
                Düzenle
              </Button>
              <Button
                icon={project.archived ? ArchiveRestore : Archive}
                onClick={() => setArchived(!project.archived)}
              >
                {project.archived ? 'Arşivden çıkar' : 'Arşivle'}
              </Button>
              <IconButton
                icon={Trash2}
                label="Projeyi sil"
                onClick={() => setConfirmDelete(true)}
                className="hover:bg-rose-50 hover:text-rose-600"
              />
            </>
          }
        />

        <SelectionProvider ids={shown.map((t) => t.id)}>
          <TaskCursorProvider>
          <Columns
            main={
              <>
                <Progress tasks={list} />
                <QuickAdd projectId={project.id} />

                {tasks && list.length === 0 ? (
                  <EmptyState
                    icon={ListTodo}
                    title="Bu projede henüz görev yok"
                    action={
                      <Button variant="primary" icon={Plus} onClick={() => document.getElementById(QUICK_ADD_ID)?.focus()}>
                        İlk görevi ekle
                      </Button>
                    }
                  >
                    Projenin işlerini yazın. Tarih verirseniz o günün planına düşer; vermezseniz tarihsiz kalır.
                  </EmptyState>
                ) : board ? (
                  <>
                    <TaskBoard tasks={list} context="project" openId={boardOpen} onOpen={setBoardOpen} />
                    <TaskSection
                      title="İptal edilenler"
                      tasks={cancelled}
                      context="project"
                      expanded={expanded}
                      onToggle={toggle}
                      collapsible
                      defaultOpen={false}
                    />
                  </>
                ) : (
                  <>
                    <TaskSection
                      title="Onay bekleyen"
                      tasks={drafts}
                      context="project"
                      expanded={expanded}
                      onToggle={toggle}
                      selectToggle
                    />
                    <TaskSection
                      title="Aktif"
                      tasks={active}
                      context="project"
                      expanded={expanded}
                      onToggle={toggle}
                      selectToggle={drafts.length === 0}
                    />
                  </>
                )}
              </>
            }
            aside={
              !board && closed.length > 0 && (
                <TaskSection
                  title="Kapananlar"
                  tasks={closed}
                  context="project"
                  expanded={expanded}
                  onToggle={toggle}
                  collapsible
                  selectToggle={drafts.length === 0 && active.length === 0}
                />
              )
            }
          />
        </TaskCursorProvider>
        </SelectionProvider>
      </Page>

      <ProjectDialog open={editing} onClose={() => setEditing(false)} project={project} />
      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          const name = project.name
          navigate('/projeler', { replace: true })
          del.mutate({ id: project.id, message: `“${name}” projesi çöp kutusuna taşındı` })
        }}
        title="Proje silinsin mi?"
        message={
          <>
            <b className="font-semibold text-zinc-900">{project.name}</b> silinecek. Görevleri{' '}
            <b className="font-semibold text-zinc-900">silinmez</b>; projesiz olarak günlerinde kalır
            {list.length > 0 && ` (${list.length} görev)`}. Proje 30 gün çöp kutusunda kalır; geri getirince görevleri,
            notları ve başlıkları yeniden bağlanır.
          </>
        }
        confirmLabel="Projeyi sil"
      />
    </Layout>
  )
}
