import { useState } from 'react'
import { Check } from 'lucide-react'
import type { Project } from '../lib/api'
import { useCreateProject, useUpdateProject } from '../lib/hooks'
import Modal from './Modal'
import { Button, cn, fieldClass, labelClass, textareaClass } from './ui'
import { toast } from '../lib/toast'

export const PROJECT_COLORS = [
  '#6366f1', // indigo
  '#0ea5e9', // sky
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ef4444', // red
  '#ec4899', // pink
  '#8b5cf6', // violet
  '#71717a', // zinc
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
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={props.project ? 'Projeyi düzenle' : 'Yeni proje'}
      description={props.project ? undefined : 'Görevlerinizi bir proje altında toplayın ve ilerlemesini izleyin.'}
    >
      {/* Remounted on every open so the form starts from the current values. */}
      <ProjectForm {...props} />
    </Modal>
  )
}

function ProjectForm({ onClose, project, onCreated }: Props) {
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [color, setColor] = useState(project?.color ?? PROJECT_COLORS[0])
  const [dueDate, setDueDate] = useState(project?.due_date ?? '')
  const create = useCreateProject()
  const update = useUpdateProject()
  const error = create.error ?? update.error

  const submit = () => {
    const n = name.trim()
    if (!n) return
    if (project) {
      update.mutate(
        { id: project.id, patch: { name: n, description, color, due_date: dueDate || null } },
        {
          onSuccess: () => {
            onClose()
            toast({ message: 'Proje güncellendi' })
          },
        },
      )
    } else {
      create.mutate(
        { name: n, description, color, due_date: dueDate || null },
        {
          onSuccess: (p) => {
            onClose()
            onCreated?.(p)
            toast({ message: `“${p.name}” projesi oluşturuldu` })
          },
        },
      )
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-5"
    >
      <div>
        <label htmlFor="project-name" className={labelClass}>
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
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="project-desc" className={labelClass}>
          Açıklama <span className="font-normal text-zinc-400">(isteğe bağlı)</span>
        </label>
        <textarea
          id="project-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Projenin amacı, kapsamı…"
          className={textareaClass}
        />
      </div>
      <div>
        <label htmlFor="project-due" className={labelClass}>
          Teslim tarihi <span className="font-normal text-zinc-400">(isteğe bağlı)</span>
        </label>
        <div className="flex items-center gap-2">
          <input
            id="project-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={cn(fieldClass, 'w-auto')}
          />
          {dueDate && (
            <Button variant="ghost" size="sm" onClick={() => setDueDate('')}>
              Kaldır
            </Button>
          )}
        </div>
      </div>
      <fieldset>
        <legend className={labelClass}>Renk</legend>
        <div className="flex flex-wrap gap-2">
          {PROJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={cn(
                'flex size-7 items-center justify-center rounded-full ring-offset-2 transition',
                color === c ? 'ring-2 ring-zinc-900' : 'hover:scale-110',
              )}
              style={{ backgroundColor: c }}
              aria-label={`Renk ${c}`}
              aria-pressed={color === c}
            >
              {color === c && <Check className="size-3.5 text-on-color" strokeWidth={3} />}
            </button>
          ))}
        </div>
      </fieldset>

      {error && <p className="text-sm text-rose-600">Kaydedilemedi: {error.message}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onClose}>
          Vazgeç
        </Button>
        <Button type="submit" variant="primary" disabled={!name.trim() || create.isPending || update.isPending}>
          {project ? 'Kaydet' : 'Projeyi oluştur'}
        </Button>
      </div>
    </form>
  )
}
