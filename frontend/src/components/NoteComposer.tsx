import { useEffect, useRef, useState } from 'react'
import type { Memo, MemoInput } from '../lib/api'
import { useProjects, useSaveMemo } from '../lib/hooks'
import { formatLongDate, parseKey, todayKey } from '../lib/dates'
import { pasteFormatted } from '../lib/paste'
import { hasTable } from '../lib/markdown'
import { MarkdownHint, TablePreview } from './MarkdownField'
import { Button, Card, fieldClass, textareaClass } from './ui'

// A new note that is not saved yet survives leaving the page.
const DRAFT_KEY = 'jobplanner.noteDraft'

function readDraft(): MemoInput {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
    if (typeof d?.body === 'string') return { body: d.body, project_id: d.project_id ?? null }
  } catch {
    // a broken draft is no draft
  }
  return { body: '', project_id: null }
}

export const hasDraft = () => readDraft().body.trim() !== ''

/** The box for writing a new note, or editing `memo`. The date is set by itself. */
export default function NoteComposer({
  memo,
  projectId: preset = null,
  onClose,
}: {
  memo?: Memo
  /** Project a new note starts with. */
  projectId?: number | null
  onClose: () => void
}) {
  const { data: projects } = useProjects()
  const save = useSaveMemo()
  const [draft, setDraft] = useState<MemoInput>(() => {
    if (memo) return memo
    const saved = readDraft()
    return saved.body.trim() ? saved : { body: '', project_id: preset }
  })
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
  const empty = !draft.body.trim()

  const close = () => {
    if (!memo) localStorage.removeItem(DRAFT_KEY)
    onClose()
  }
  const submit = () => {
    if (empty || save.isPending || !projects) return
    save.mutate({ id: memo?.id, body: draft.body, project_id: projectId }, { onSuccess: close })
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
            onChange={(e) => setDraft({ ...draft, project_id: e.target.value ? Number(e.target.value) : null })}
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
