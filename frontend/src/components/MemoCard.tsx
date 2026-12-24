import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Folder, Pencil, Trash2 } from 'lucide-react'
import type { Memo } from '../lib/api'
import { useDeleteMemo, useProject, useSaveMemo, useTopics } from '../lib/hooks'
import { renderMarkdown, toggleChecklistLine } from '../lib/markdown'
import { topicHref } from '../lib/notes'
import { ConfirmModal } from './Modal'
import NoteComposer from './NoteComposer'
import NotePlanner from './NotePlanner'
import { Card, IconButton } from './ui'

/** A saved note: rendered in full, with its project and edit / delete. */
export default function MemoCard({ memo, header }: { memo: Memo; header?: React.ReactNode }) {
  const { data: project } = useProject(memo.project_id ?? 0)
  const topic = useTopics().data?.find((t) => t.id === memo.topic_id)
  const save = useSaveMemo()
  const del = useDeleteMemo()
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)

  if (editing) return <NoteComposer memo={memo} onClose={() => setEditing(false)} />

  return (
    <Card className="group px-5 py-4">
      <div className="mb-2 flex min-h-7 flex-wrap items-center gap-2 text-[13px]">
        {header}
        {project && (
          <Link
            to={`/projeler/${project.id}`}
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900"
          >
            <span className="size-2 rounded-full" style={{ backgroundColor: project.color }} />
            {project.name}
          </Link>
        )}
        {topic && (
          <Link
            to={topicHref(topic)}
            className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900"
          >
            <Folder className="size-3" />
            {topic.name}
          </Link>
        )}
        <span className="ml-auto flex opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
          <IconButton icon={Pencil} label="Notu düzenle" className="size-7" onClick={() => setEditing(true)} />
          <IconButton icon={Trash2} label="Notu sil" className="size-7" onClick={() => setConfirm(true)} />
        </span>
      </div>
      <NotePlanner projectId={memo.project_id}>
        {(itemAction) => (
          <div className="md">
            {renderMarkdown(memo.body, {
              itemAction,
              onToggle: (line) =>
                save.mutate({
                  id: memo.id,
                  project_id: memo.project_id,
                  topic_id: memo.topic_id,
                  body: toggleChecklistLine(memo.body, line),
                }),
            })}
          </div>
        )}
      </NotePlanner>
      <ConfirmModal
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => del.mutate({ id: memo.id, message: 'Not çöp kutusuna taşındı' })}
        title="Not silinsin mi?"
        message="Not çöp kutusuna taşınır; 30 gün içinde geri getirebilirsiniz."
        confirmLabel="Notu sil"
      />
    </Card>
  )
}
