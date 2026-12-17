import { useState } from 'react'
import { Check } from 'lucide-react'
import type { Project } from '../lib/api'
import { useCreateProject, useUpdateProject } from '../lib/hooks'
import Modal from './Modal'

export const PROJECT_COLORS = [
  '#6366f1', // indigo
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ef4444', // red
  '#ec4899', // pink
  '#8b5cf6', // violet
  '#64748b', // slate
]

type Props = {
  open: boolean
  onClose: () => void
  /** Edit this project; omit to create a new one. */
  project?: Project
  onCreated?: (p: Project) => void
}

export default function ProjectDialog(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} title={props.project ? 'Projeyi düzenle' : 'Yeni proje'}>
      {/* Remounted on every open so the form starts from the current values. */}
      <ProjectForm {...props} />
    </Modal>
  )
}

function ProjectForm({ onClose, project, onCreated }: Props) {
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[0])
  const create = useCreateProject()
  const update = useUpdateProject()
  const error = create.error ?? update.error

  const submit = () => {
    const n = name.trim()
    if (!n) return
    if (project) {
      update.mutate({ id: project.id, patch: { name: n, description, color } }, { onSuccess: onClose })
    } else {
      create.mutate(
        { name: n, description, color },
        {
          onSuccess: (p) => {
            onClose()
            onCreated?.(p)
          },
        },
      )
    }
  }

  const field =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100'

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="project-name" className="mb-1 block text-xs font-medium text-slate-500">
          Ad
        </label>
        <input
          id="project-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
          autoFocus
          autoComplete="off"
          placeholder="Örn. Web sitesi yenileme"
          className={field}
        />
      </div>
      <div>
        <label htmlFor="project-desc" className="mb-1 block text-xs font-medium text-slate-500">
          Açıklama
        </label>
        <textarea
          id="project-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Projenin amacı, kapsamı…"
          className={`${field} resize-y`}
        />
      </div>
      <fieldset>
        <legend className="mb-1.5 block text-xs font-medium text-slate-500">Renk</legend>
        <div className="flex flex-wrap gap-2">
          {PROJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`flex size-8 items-center justify-center rounded-full ring-offset-2 transition ${
                color === c ? 'ring-2 ring-slate-400' : 'hover:scale-110'
              }`}
              style={{ backgroundColor: c }}
              aria-label={`Renk ${c}`}
              aria-pressed={color === c}
            >
              {color === c && <Check className="size-4 text-white" strokeWidth={3} />}
            </button>
          ))}
        </div>
      </fieldset>

      {error && <p className="text-sm text-rose-600">Kaydedilemedi: {error.message}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          Vazgeç
        </button>
        <button
          type="submit"
          disabled={!name.trim() || create.isPending || update.isPending}
          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          {project ? 'Kaydet' : 'Oluştur'}
        </button>
      </div>
    </form>
  )
}
