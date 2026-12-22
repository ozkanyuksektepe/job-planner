import { useState } from 'react'
import type { Topic } from '../lib/api'
import { useSaveTopic, useTopics } from '../lib/hooks'
import { fold } from '../lib/search'
import Modal from './Modal'
import { Button, fieldClass, labelClass } from './ui'

type Props = {
  open: boolean
  onClose: () => void
  projectId: number
  /** The topic to rename; without it a new one is created. */
  topic?: Topic
  /** Replaces the line under the heading. */
  description?: string
  onSaved?: (t: Topic) => void
}

export default function TopicDialog(props: Props) {
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={props.topic ? 'Başlığı yeniden adlandır' : 'Yeni başlık'}
      description={props.description ?? (props.topic ? undefined : 'Projenin notlarını bir başlık altında toplayın.')}
    >
      <TopicForm {...props} />
    </Modal>
  )
}

function TopicForm({ onClose, projectId, topic, onSaved }: Props) {
  const { data: topics } = useTopics()
  const save = useSaveTopic()
  const [name, setName] = useState(topic?.name ?? '')
  const taken = topics?.some(
    (t) => t.project_id === projectId && t.id !== topic?.id && fold(t.name) === fold(name.trim()),
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim() || taken || save.isPending) return
        save.mutate(
          { id: topic?.id, project_id: projectId, name },
          {
            onSuccess: (t) => {
              onClose()
              onSaved?.(t)
            },
          },
        )
      }}
    >
      <label htmlFor="topic-name" className={labelClass}>
        Başlık
      </label>
      <input
        id="topic-name"
        autoFocus
        value={name}
        maxLength={120}
        onChange={(e) => setName(e.target.value)}
        placeholder="Örn. Toplantı notları"
        className={fieldClass}
      />
      {taken && <p className="mt-1.5 text-xs text-rose-600">Bu projede aynı adda bir başlık var.</p>}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Vazgeç
        </Button>
        <Button type="submit" variant="primary" disabled={!name.trim() || taken || save.isPending}>
          {topic ? 'Kaydet' : 'Başlık aç'}
        </Button>
      </div>
    </form>
  )
}
