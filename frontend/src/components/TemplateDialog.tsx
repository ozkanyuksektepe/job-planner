import { useState } from 'react'
import type { Template, TemplateInput } from '../lib/api'
import { useProjects, useSaveTemplate } from '../lib/hooks'
import { PRIORITY_LABEL } from '../lib/tasks'
import { ESTIMATES, formatDuration } from '../lib/time'
import { toast } from '../lib/toast'
import Modal from './Modal'
import TagInput from './TagInput'
import { Button, fieldClass, labelClass, textareaClass } from './ui'

type Props = {
  open: boolean
  onClose: () => void
  /** Edit this template; omit to create a new one. */
  template?: Template
}

/** Create or edit a task template: the task's fields and its checklist, one step per line. */
export default function TemplateDialog(props: Props) {
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={props.template ? 'Şablonu düzenle' : 'Yeni şablon'}
      description={
        props.template ? undefined : 'Sık eklediğiniz bir görevi alt adımlarıyla hazırlayın, tek adımda ekleyin.'
      }
    >
      <TemplateForm {...props} />
    </Modal>
  )
}

function TemplateForm({ onClose, template }: Props) {
  const { data: projects } = useProjects()
  const save = useSaveTemplate()
  const [name, setName] = useState(template?.name ?? '')
  const [title, setTitle] = useState(template?.title ?? '')
  const [description, setDescription] = useState(template?.description ?? '')
  const [projectId, setProjectId] = useState<number | null>(template?.project_id ?? null)
  const [priority, setPriority] = useState(template?.priority ?? 0)
  const [planTime, setPlanTime] = useState(template?.plan_time ?? '')
  const [estimate, setEstimate] = useState<number | null>(template?.estimate_minutes ?? null)
  const [tags, setTags] = useState(template?.tags ?? [])
  const [steps, setSteps] = useState((template?.subtasks ?? []).join('\n'))

  const submit = () => {
    if (!title.trim()) return
    const input: TemplateInput = {
      name: name.trim() || title.trim(),
      title: title.trim(),
      description,
      project_id: projectId,
      priority,
      plan_time: planTime || null,
      estimate_minutes: estimate,
      subtasks: steps.split('\n').map((s) => s.trim()).filter(Boolean),
      tags,
    }
    save.mutate(
      { id: template?.id, input },
      {
        onSuccess: (t) => {
          onClose()
          toast({ message: template ? 'Şablon güncellendi' : `“${t.name}” şablonu oluşturuldu` })
        },
      },
    )
  }

  const usable = projects?.filter((p) => !p.archived || p.id === projectId) ?? []
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="tpl-title" className={labelClass}>
          Görev başlığı
        </label>
        <input
          id="tpl-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={500}
          autoFocus
          autoComplete="off"
          placeholder="Örn. Fatura kes"
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="tpl-name" className={labelClass}>
          Şablon adı <span className="font-normal text-zinc-400">(boşsa başlık; hızlı eklemede +ad)</span>
        </label>
        <input
          id="tpl-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
          autoComplete="off"
          placeholder={title || 'Örn. Fatura'}
          className={fieldClass}
        />
      </div>
      <div>
        <label htmlFor="tpl-desc" className={labelClass}>
          Açıklama <span className="font-normal text-zinc-400">(Markdown)</span>
        </label>
        <textarea
          id="tpl-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className={textareaClass}
        />
      </div>
      <div>
        <label htmlFor="tpl-steps" className={labelClass}>
          Alt adımlar <span className="font-normal text-zinc-400">(her satıra bir adım)</span>
        </label>
        <textarea
          id="tpl-steps"
          value={steps}
          onChange={(e) => setSteps(e.target.value)}
          rows={4}
          placeholder={'Tutarı kontrol et\nPDF gönder'}
          className={textareaClass}
        />
      </div>
      <div>
        <label htmlFor="tpl-tags" className={labelClass}>
          Etiketler
        </label>
        <TagInput id="tpl-tags" value={tags} onChange={setTags} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="tpl-project" className={labelClass}>
            Proje
          </label>
          <select
            id="tpl-project"
            value={projectId ?? ''}
            onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)}
            className={fieldClass}
          >
            <option value="">Projesiz</option>
            {usable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tpl-priority" className={labelClass}>
            Öncelik
          </label>
          <select
            id="tpl-priority"
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
            className={fieldClass}
          >
            {PRIORITY_LABEL.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tpl-time" className={labelClass}>
            Saat
          </label>
          <input
            id="tpl-time"
            type="time"
            value={planTime}
            onChange={(e) => setPlanTime(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="tpl-estimate" className={labelClass}>
            Süre
          </label>
          <select
            id="tpl-estimate"
            value={estimate ?? ''}
            onChange={(e) => setEstimate(e.target.value ? Number(e.target.value) : null)}
            className={fieldClass}
          >
            <option value="">Yok</option>
            {[...new Set([...ESTIMATES, ...(estimate ? [estimate] : [])])]
              .sort((a, b) => a - b)
              .map((m) => (
                <option key={m} value={m}>
                  {formatDuration(m)}
                </option>
              ))}
          </select>
        </div>
      </div>
      {save.error && <p className="text-sm text-rose-600">Kaydedilemedi: {save.error.message}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onClose}>
          Vazgeç
        </Button>
        <Button type="submit" variant="primary" disabled={!title.trim() || save.isPending}>
          {template ? 'Kaydet' : 'Oluştur'}
        </Button>
      </div>
    </form>
  )
}
