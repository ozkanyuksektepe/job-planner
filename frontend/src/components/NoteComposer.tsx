import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { Memo, MemoInput } from '../lib/api'
import { useProjects, useSaveMemo, useTopics } from '../lib/hooks'
import { formatLongDate, parseKey, todayKey } from '../lib/dates'
import { pasteFormatted } from '../lib/paste'
import { hasTable } from '../lib/markdown'
import { MarkdownHint, TablePreview } from './MarkdownField'
import { Button, Card, fieldClass, IconButton, textareaClass } from './ui'

// A new note that is not saved yet survives leaving the page.
const DRAFT_KEY = 'jobplanner.noteDraft'

function readDraft(): MemoInput {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
    if (typeof d?.body === 'string') return { body: d.body, project_id: d.project_id ?? null, topic_id: d.topic_id ?? null }
  } catch {
    // a broken draft is no draft
  }
  return { body: '', project_id: null, topic_id: null }
}

export const hasDraft = () => readDraft().body.trim() !== ''

/** The box for writing a new note, or editing `memo`. The date is set by itself. */
export default function NoteComposer({
  memo,
  projectId: presetProject = null,
  topicId: presetTopic = null,
  onClose,
}: {
  memo?: Memo
  /** Project a new note starts with. */
  projectId?: number | null
  /** Topic (of that project) a new note starts under. */
  topicId?: number | null
  onClose: () => void
}) {
  const { data: projects } = useProjects()
  const save = useSaveMemo()
  const [draft, setDraft] = useState<MemoInput>(() => {
    if (memo) return memo
    const saved = readDraft()
    // Opened inside a project, the note belongs there, whatever the draft said.
    return presetProject === null ? saved : { ...saved, project_id: presetProject, topic_id: presetTopic }
  })
  const { data: topics } = useTopics()
  /** Name being typed for a topic that does not exist yet. */
  const [newTopic, setNewTopic] = useState<string | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = area.current
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
  }, [])
  useEffect(() => {
    if (memo) return
    if (draft.body.trim()) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    else localStorage.removeItem(DRAFT_KEY)
  }, [memo, draft])

  // A draft may point at a project that was deleted or archived since.
  const usable = (projects ?? []).filter((p) => !p.archived || p.id === memo?.project_id)
  const projectId = usable.some((p) => p.id === draft.project_id) ? draft.project_id : null
  const projectTopics = (topics ?? []).filter((t) => t.project_id === projectId)
  const topicId = projectTopics.some((t) => t.id === draft.topic_id) ? draft.topic_id : null
  const empty = !draft.body.trim()

  const close = () => {
    if (!memo) localStorage.removeItem(DRAFT_KEY)
    onClose()
  }
  const submit = () => {
    if (empty || save.isPending || !projects || !topics) return
    save.mutate(
      {
        id: memo?.id,
        body: draft.body,
        project_id: projectId,
        topic_id: topicId,
        newTopic: newTopic?.trim() || undefined,
      },
      { onSuccess: close },
    )
  }

  return (
    <Card className="p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            submit()
          }
        }}
      >
        <textarea
          ref={area}
          value={draft.body}
          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          onPaste={pasteFormatted}
          rows={Math.max(5, Math.min(16, draft.body.split('\n').length + 1))}
          placeholder="Notunuzu yazın ya da yapıştırın: metin, liste, tablo…"
          aria-label="Not"
          className={textareaClass}
        />
        {hasTable(draft.body) && <TablePreview value={draft.body} className="mt-3 pt-2" />}
        <MarkdownHint className="mt-1.5" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={projectId ?? ''}
            onChange={(e) => {
              setDraft({ ...draft, project_id: e.target.value ? Number(e.target.value) : null, topic_id: null })
              setNewTopic(null)
            }}
            aria-label="Proje"
            className={`${fieldClass} !w-auto max-w-56`}
          >
            <option value="">Projesiz</option>
            {usable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {projectId !== null &&
            (newTopic === null ? (
              <select
                value={topicId ?? ''}
                onChange={(e) => {
                  if (e.target.value === 'new') setNewTopic('')
                  else setDraft({ ...draft, topic_id: e.target.value ? Number(e.target.value) : null })
                }}
                aria-label="Başlık"
                className={`${fieldClass} !w-auto max-w-56`}
              >
                <option value="">Başlıksız</option>
                {projectTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
                <option value="new">+ Yeni başlık…</option>
              </select>
            ) : (
              <span className="flex items-center gap-1">
                <input
                  autoFocus
                  value={newTopic}
                  maxLength={120}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="Yeni başlığın adı"
                  aria-label="Yeni başlığın adı"
                  className={`${fieldClass} !w-48`}
                />
                <IconButton icon={X} label="Yeni başlıktan vazgeç" onClick={() => setNewTopic(null)} />
              </span>
            ))}
          <span className="text-xs text-zinc-400">{formatLongDate(parseKey(memo?.date ?? todayKey())!)}</span>
          <span className="ml-auto flex gap-2">
            <Button variant="ghost" onClick={close}>
              Vazgeç
            </Button>
            <Button type="submit" variant="primary" disabled={empty || save.isPending} title="⌘ Enter">
              Kaydet
            </Button>
          </span>
        </div>
      </form>
    </Card>
  )
}
