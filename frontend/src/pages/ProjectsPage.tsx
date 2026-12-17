import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, FolderKanban, Plus } from 'lucide-react'
import Layout from '../components/Layout'
import ProjectDialog from '../components/ProjectDialog'
import { useProjects } from '../lib/hooks'
import type { Project } from '../lib/api'

export default function ProjectsPage() {
  const { data: projects, isPending } = useProjects()
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const navigate = useNavigate()

  const active = projects?.filter((p) => !p.archived) ?? []
  const archived = projects?.filter((p) => p.archived) ?? []

  return (
    <Layout active="projects">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-10">
        <header className="mb-6 flex flex-wrap items-end gap-4">
          <div className="mr-auto">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Projeler</h1>
            <p className="mt-1 text-sm text-slate-500">Her projenin görevlerini ve ilerlemesini buradan takip edin.</p>
          </div>
          <button
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="size-4" />
            Yeni proje
          </button>
        </header>

        {isPending ? (
          <p className="py-8 text-center text-sm text-slate-400">Yükleniyor…</p>
        ) : projects?.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-slate-300 px-6 py-14 text-center">
            <FolderKanban className="mx-auto size-10 text-slate-300" />
            <h2 className="mt-3 font-medium text-slate-700">Henüz proje yok</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              Bir proje oluşturun, görevlerini yazın, onaylayın ve ilerlemesini takip edin.
            </p>
            <button
              onClick={() => setCreating(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="size-4" />
              İlk projeyi oluştur
            </button>
          </section>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {active.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
            </div>

            {archived.length > 0 && (
              <section className="mt-8">
                <button
                  onClick={() => setShowArchived((v) => !v)}
                  className="mb-3 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-600"
                  aria-expanded={showArchived}
                >
                  <ChevronRight className={`size-4 transition-transform ${showArchived ? 'rotate-90' : ''}`} />
                  Arşiv ({archived.length})
                </button>
                {showArchived && (
                  <div className="grid gap-4 opacity-75 sm:grid-cols-2 lg:grid-cols-3">
                    {archived.map((p) => (
                      <ProjectCard key={p.id} project={p} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      <ProjectDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(p) => navigate(`/projeler/${p.id}`)}
      />
    </Layout>
  )
}

function ProjectCard({ project: p }: { project: Project }) {
  const pct = p.stats.total ? Math.round((p.stats.done / p.stats.total) * 100) : 0
  return (
    <Link
      to={`/projeler/${p.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="h-1.5" style={{ backgroundColor: p.color }} />
      <div className="flex flex-1 flex-col p-4">
        <h2 className="font-semibold text-slate-900 group-hover:text-indigo-700">{p.name}</h2>
        {p.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{p.description}</p>}

        <div className="mt-auto pt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
            <span>
              {p.stats.done} / {p.stats.total} tamamlandı
            </span>
            <span>%{pct}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: p.color }} />
          </div>
          <div className="mt-2 flex gap-3 text-xs">
            {p.stats.draft > 0 && <span className="text-amber-700">{p.stats.draft} onay bekliyor</span>}
            {p.stats.open > 0 && <span className="text-indigo-700">{p.stats.open} aktif</span>}
            {p.stats.total === 0 && <span className="text-slate-400">Henüz görev yok</span>}
          </div>
        </div>
      </div>
    </Link>
  )
}
