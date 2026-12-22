import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Plus, Tag, Tags, Trash2 } from 'lucide-react'
import Layout from '../components/Layout'
import Modal, { ConfirmModal } from '../components/Modal'
import { Button, EmptyState, IconButton, Page, PageHeader, Spinner, fieldClass, labelClass } from '../components/ui'
import type { TagCount } from '../lib/api'
import { useChangeTag, useCreateTag, useTags } from '../lib/hooks'
import { normalizeTag, tagHref } from '../lib/tags'
import { toast } from '../lib/toast'

/** Every tag: create one, open its tasks, rename (or merge) it, or take it off everything. */
export default function TagsPage() {
  const { data: tags, isPending } = useTags()
  const change = useChangeTag()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<TagCount | null>(null)
  const [removing, setRemoving] = useState<TagCount | null>(null)

  return (
    <Layout active="tags">
      <Page>
        <PageHeader
          title="Etiketler"
          description="Görevleri projeden bağımsız gruplayın: görev eklerken @etiket yazın."
          actions={
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Yeni etiket
            </Button>
          }
        />

        {isPending ? (
          <Spinner />
        ) : !tags?.length ? (
          <EmptyState icon={Tags} title="Henüz etiket yok">
            “Yeni etiket” ile oluşturun, bir görev eklerken “Ali'yi ara @telefon” yazın ya da görevi açıp Etiketler alanını doldurun.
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
          open={creating}
          onClose={() => setCreating(false)}
          title="Yeni etiket"
          description="Harf, rakam, - _ . kullanılabilir; boşluklar tireye döner."
        >
          <CreateForm known={tags ?? []} onClose={() => setCreating(false)} />
        </Modal>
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
          message={
            removing?.total
              ? `@${removing.tag} etiketi ${removing.total} görevden kaldırılacak. Görevler silinmez.`
              : `@${removing?.tag ?? ''} etiketi silinecek. Hiçbir görevde kullanılmıyor.`
          }
          confirmLabel="Kaldır"
        />
      </Page>
    </Layout>
  )
}

function CreateForm({ known, onClose }: { known: TagCount[]; onClose: () => void }) {
  const [name, setName] = useState('')
  const create = useCreateTag()
  const tag = normalizeTag(name)
  const taken = known.some((k) => k.tag === tag)
  const error = !name.trim()
    ? null
    : !tag
      ? 'Etiket yalnızca harf, rakam, - _ . içerebilir (en fazla 32).'
      : taken
        ? `@${tag} zaten var.`
        : null
  const blocked = !tag || taken || create.isPending
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (blocked) return
        create.mutate(tag, {
          onSuccess: (t) => {
            toast({ message: `@${t.tag} oluşturuldu` })
            onClose()
          },
        })
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor="new-tag-name" className={labelClass}>
          Etiket adı
        </label>
        <input
          id="new-tag-name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Örn. telefon"
          autoComplete="off"
          className={fieldClass}
        />
        {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Vazgeç
        </Button>
        <Button type="submit" variant="primary" disabled={blocked}>
          Oluştur
        </Button>
      </div>
    </form>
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
