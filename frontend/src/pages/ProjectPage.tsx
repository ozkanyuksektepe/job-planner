import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, ArchiveRestore, ListTodo, Pencil, Trash2 } from 'lucide-react'
import Layout from '../components/Layout'
import { ConfirmModal } from '../components/Modal'
import Progress from '../components/Progress'
import ProjectDialog from '../components/ProjectDialog'
import QuickAdd from '../components/QuickAdd'
import TaskSection from '../components/TaskSection'
import { useDeleteProject, useProject, useTasks, useUpdateProject } from '../lib/hooks'
import { isClosed } from '../lib/tasks'

export default function ProjectPage() {
  const id = Number(useParams().id)
  const { data: project, isPending } = useProject(id)
  const { data: tasks } = useTasks({ project_id: id })
  const update = useUpdateProject()
  const del = useDeleteProject()
  const navigate = useNavigate()

  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const toggle = (tid: number) => setExpanded((cur) => (cur === tid ? null : tid))

  if (!project) {
    return (
      <Layout active="projects">
        <div className="px-10 py-16 text-center text-sm text-slate-500">
          {isPending ? (
            'Yükleniyor…'
          ) : (
            <>
              Proje bulunamadı.{' '}
              <Link to="/projeler" className="text-indigo-600 hover:underline">
                Projelere dön
              </Link>
            </>
          )}
        </div>
      </Layout>
    )
  }

  const list = tasks ?? []
  const drafts = list.filter((t) => t.status === 'draft')
  const active = list.filter((t) => t.status === 'approved' || t.status === 'in_progress')
  const closed = list.filter((t) => isClosed(t.status))

  const btn =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-600 shadow-sm hover:bg-slate-50'

  return (
    <Layout active={project.archived ? 'projects' : project.id}>
      <div className="mx-auto max-w-3xl px-6 py-8 sm:px-10">
        <header className="mb-6">
          <div className="flex flex-wrap items-start gap-4">
            <div className="mr-auto min-w-0">
              <Link to="/projeler" className="text-sm font-medium text-slate-500 hover:text-slate-700">
                Projeler
              </Link>
              <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-semibold tracking-tight text-slate-900">
                <span className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} />
                <span className="break-words">{project.name}</span>
                {project.archived && (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">
                    Arşivde
                  </span>
                )}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setEditing(true)} className={btn}>
                <Pencil className="size-4" />
                Düzenle
              </button>
              <button
                onClick={() => update.mutate({ id: project.id, patch: { archived: !project.archived } })}
                className={btn}
              >
                {project.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                {project.archived ? 'Arşivden çıkar' : 'Arşivle'}
              </button>
              <button onClick={() => setConfirmDelete(true)} className={`${btn} text-rose-600 hover:bg-rose-50`}>
                <Trash2 className="size-4" />
                Sil
              </button>
            </div>
          </div>
          {project.description && (
            <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{project.description}</p>
          )}
        </header>

        <div className="space-y-6">
          <Progress tasks={list} />
          <QuickAdd projectId={project.id} />

          {tasks && list.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center">
              <ListTodo className="mx-auto size-9 text-slate-300" />
              <h2 className="mt-3 font-medium text-slate-700">Bu projede henüz görev yok</h2>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                Görevleri yazın; tarih vermek isterseniz kutunun yanındaki tarihi seçin, yoksa tarihsiz kalır.
              </p>
            </section>
          ) : (
            <>
              <TaskSection title="Onay bekleyen" tasks={drafts} context="project" expanded={expanded} onToggle={toggle} />
              <TaskSection title="Aktif" tasks={active} context="project" expanded={expanded} onToggle={toggle} />
              <TaskSection
                title="Kapananlar"
                tasks={closed}
                context="project"
                expanded={expanded}
                onToggle={toggle}
                collapsible
              />
            </>
          )}
        </div>
      </div>

      <ProjectDialog open={editing} onClose={() => setEditing(false)} project={project} />
      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          navigate('/projeler', { replace: true })
          del.mutate(project.id)
        }}
        title="Proje silinsin mi?"
        message={
          <>
            <b>{project.name}</b> silinecek. Görevleri <b>silinmez</b>; projesiz olarak günlerinde kalır.
            {list.length > 0 && ` (${list.length} görev)`}
          </>
        }
        confirmLabel="Projeyi sil"
      />
    </Layout>
  )
}
