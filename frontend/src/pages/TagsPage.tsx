import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Tag, Tags, Trash2 } from 'lucide-react'
import Layout from '../components/Layout'
import Modal, { ConfirmModal } from '../components/Modal'
import { Button, EmptyState, IconButton, Page, PageHeader, Spinner, fieldClass, labelClass } from '../components/ui'
import type { TagCount } from '../lib/api'
import { useChangeTag, useTags } from '../lib/hooks'
import { normalizeTag, tagHref } from '../lib/tags'
import { toast } from '../lib/toast'

/** Every tag in use: open its tasks, rename (or merge) it, or take it off everything. */
export default function TagsPage() {
  const { data: tags, isPending } = useTags()
  const change = useChangeTag()
  const [editing, setEditing] = useState<TagCount | null>(null)
  const [removing, setRemoving] = useState<TagCount | null>(null)

  return (
    <Layout active="tags">
      <Page>
        <PageHeader
          title="Etiketler"
          description="Görevleri projeden bağımsız gruplayın: hızlı eklemede ya da düzenleyicide @etiket."
        />

        {isPending ? (
          <Spinner />
        ) : !tags?.length ? (
          <EmptyState icon={Tags} title="Henüz etiket yok">
            Bir görev eklerken “Ali'yi ara @telefon” yazın ya da görevi açıp Etiketler alanını doldurun.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-card">
            {tags.map((t) => (
              <li key={t.tag} className="flex items-center gap-3 px-4 py-2.5">
                <Tag className="size-4 shrink-0 text-zinc-400" />
                <Link to={tagHref(t.tag)} className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-900 hover:underline">
                  @{t.tag}
                </Link>
                <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
                  {t.open} açık · {t.total} görev
                </span>
                <IconButton icon={Pencil} label="Yeniden adlandır" onClick={() => setEditing(t)} />
                <IconButton icon={Trash2} label="Etiketi kaldır" onClick={() => setRemoving(t)} />
              </li>
            ))}
          </ul>
        )}

        <Modal
          open={editing != null}
          onClose={() => setEditing(null)}
          title="Etiketi yeniden adlandır"
          description="Var olan bir etiketin adını yazarsanız ikisi birleşir."
        >
          {editing && (
            <RenameForm
              tag={editing.tag}
              onCancel={() => setEditing(null)}
              onSubmit={(name) => {
                const from = editing.tag
                setEditing(null)
                if (name !== from)
                  change.mutate({ tag: from, name }, { onSuccess: () => toast({ message: `@${from} → @${name}` }) })
              }}
            />
          )}
        </Modal>
        <ConfirmModal
          open={removing != null}
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            const t = removing
            setRemoving(null)
            if (t)
              change.mutate(
                { tag: t.tag, name: null },
                { onSuccess: () => toast({ message: `@${t.tag} etiketi kaldırıldı` }) },
              )
          }}
          title="Etiket kaldırılsın mı?"
          message={`@${removing?.tag ?? ''} etiketi ${removing?.total ?? 0} görevden kaldırılacak. Görevler silinmez.`}
          confirmLabel="Kaldır"
        />
      </Page>
    </Layout>
  )
}

function RenameForm({ tag, onSubmit, onCancel }: { tag: string; onSubmit: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(tag)
  const next = normalizeTag(name)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (next) onSubmit(next)
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="tag-name" className={labelClass}>
          Yeni ad
        </label>
        <input
          id="tag-name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          className={fieldClass}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Vazgeç
        </Button>
        <Button type="submit" variant="primary" disabled={!next}>
          Kaydet
        </Button>
      </div>
    </form>
  )
}
