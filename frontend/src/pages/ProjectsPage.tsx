import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, FolderKanban, NotebookText, Plus } from 'lucide-react'
import DueBadge from '../components/DueBadge'
import Layout from '../components/Layout'
import ProjectDialog from '../components/ProjectDialog'
import { Button, buttonClass, cn, EmptyState, Page, PageHeader, ProgressBar, Spinner } from '../components/ui'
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
      <Page wide>
        <PageHeader
          title="Projeler"
          description="Her projenin görevlerini ve ilerlemesini buradan takip edin."
          actions={
            <>
              <Link to="/notlar" className={buttonClass('secondary', 'md')}>
                <NotebookText className="size-4" />
                Notlara git
              </Link>
              <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                Yeni proje
              </Button>
            </>
          }
        />

        {isPending ? (
          <Spinner />
        ) : projects?.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="Henüz proje yok"
            action={
              <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                İlk projeyi oluştur
              </Button>
            }
          >
            Bir proje oluşturun, görevlerini yazın, onaylayın ve ilerlemesini takip edin.
          </EmptyState>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {active.map((p) => (
                <ProjectCard key={p.id} project={p} />
              ))}
              <button
                onClick={() => setCreating(true)}
                className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-200 text-sm font-medium text-zinc-400 transition-colors hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-600"
              >
                <Plus className="size-5" />
                Yeni proje
              </button>
            </div>

            {archived.length > 0 && (
              <section className="mt-10">
                <button
                  onClick={() => setShowArchived((v) => !v)}
                  className="mb-3 flex items-center gap-1.5 px-1 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase hover:text-zinc-600"
                  aria-expanded={showArchived}
                >
                  <ChevronRight className={cn('-ml-1 size-3.5 transition-transform', showArchived && 'rotate-90')} />
                  Arşiv <span className="font-medium text-zinc-300">{archived.length}</span>
                </button>
                {showArchived && (
                  <div className="grid gap-4 opacity-70 sm:grid-cols-2 lg:grid-cols-3">
                    {archived.map((p) => (
                      <ProjectCard key={p.id} project={p} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </Page>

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
      className="group flex min-h-40 flex-col rounded-xl border border-zinc-200/80 bg-white p-5 shadow-card transition hover:border-zinc-300 hover:shadow-pop"
    >
      <div className="flex items-center gap-2.5">
        <span
          className="flex size-8 items-center justify-center rounded-lg text-sm font-semibold text-on-color"
          style={{ backgroundColor: p.color }}
          aria-hidden
        >
          {p.name.trim().charAt(0).toLocaleUpperCase('tr')}
        </span>
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-zinc-900">{p.name}</h2>
      </div>
      {p.due_date && <DueBadge project={p} compact className="mt-3 self-start" />}
      {p.description && <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-zinc-500">{p.description}</p>}

      <div className="mt-auto pt-5">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="text-zinc-500">
            <span className="font-semibold text-zinc-900 tabular-nums">
              {p.stats.done}/{p.stats.total}
            </span>{' '}
            tamamlandı
          </span>
          <span className="text-zinc-400 tabular-nums">%{pct}</span>
        </div>
        <ProgressBar value={pct} color={p.color} />
        <div className="mt-3 flex gap-4 text-xs text-zinc-500">
          {p.stats.draft > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-amber-400" />
              {p.stats.draft} onay bekliyor
            </span>
          )}
          {p.stats.open > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-indigo-500" />
              {p.stats.open} aktif
            </span>
          )}
          {p.stats.total === 0 && <span className="text-zinc-400">Henüz görev yok</span>}
        </div>
      </div>
    </Link>
  )
}
