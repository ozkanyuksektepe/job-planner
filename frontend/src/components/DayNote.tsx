import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Check, NotebookPen, X } from 'lucide-react'
import { useDayNote, useSaveNote } from '../lib/hooks'
import { Button, cn, IconButton } from './ui'
import NotePlanner from './NotePlanner'
import MarkdownField, { type MarkdownFieldHandle } from './MarkdownField'

/** Links with this hash open the day with its note ready to type in. */
export const NOTE_HASH = '#gunun-notu'

/** Opens and closes the day's note; says whether the day has one, as the note itself is hidden. */
export function DayNoteButton({ date, open, onToggle }: { date: string; open: boolean; onToggle: () => void }) {
  const { data: note } = useDayNote(date)
  const written = !!note?.body.trim()
  return (
    <Button
      icon={NotebookPen}
      onClick={onToggle}
      aria-expanded={open}
      title={written ? 'Bu günün notunu aç ya da kapat' : 'Bu güne not yaz'}
      className={open ? 'bg-zinc-100' : undefined}
    >
      {written ? 'Günün notu' : 'Not ekle'}
      {written && <span className="size-1.5 rounded-full bg-accent-500" aria-hidden />}
    </Button>
  )
}

/**
 * The day's free-text note; saves itself shortly after typing stops. While closed it stays
 * mounted (hidden), so text whose save is under way or failed is still there when reopened.
 */
export default function DayNote({ date, open, onClose }: { date: string; open: boolean; onClose: () => void }) {
  const { data: note, isPending } = useDayNote(date)
  if (isPending || !note) {
    return open ? <div className="h-36 animate-pulse rounded-xl border border-zinc-200/80 bg-zinc-50" /> : null
  }
  return <NoteEditor key={date} date={date} initial={note.body} open={open} onClose={onClose} />
}

function NoteEditor({
  date,
  initial,
  open,
  onClose,
}: {
  date: string
  initial: string
  open: boolean
  onClose: () => void
}) {
  const [body, setBody] = useState(initial)
  const save = useSaveNote(date)
  const lastSaved = useRef(initial)

  const commit = () => {
    if (body !== lastSaved.current) {
      lastSaved.current = body
      save.mutate(body)
    }
  }
  const commitRef = useRef(commit)
  commitRef.current = commit
  useEffect(() => {
    const t = setTimeout(() => commitRef.current(), 800)
    return () => clearTimeout(t)
  }, [body])
  useEffect(() => () => commitRef.current(), []) // save pending text when leaving the day

  // An empty note, or one opened by a link to it, starts ready to type; else it is shown to read.
  const { hash, key: locationKey } = useLocation()
  const bodyRef = useRef(body)
  bodyRef.current = body
  const field = useRef<MarkdownFieldHandle>(null)
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    section.current?.scrollIntoView({ block: 'nearest' })
    if (hash === NOTE_HASH || !bodyRef.current.trim()) field.current?.edit()
  }, [open, hash, locationKey])

  const pending = save.isPending || body !== lastSaved.current

  return (
    <section
      ref={section}
      hidden={!open}
      className="rounded-xl border border-zinc-200/80 bg-white shadow-card transition focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-900/5">
      <div className="flex items-center gap-2 px-4 pt-3.5">
        <NotebookPen className="size-4 text-zinc-400" />
        <label htmlFor={`note-${date}`} className="text-[13px] font-semibold text-zinc-900">
          Günün notu
        </label>
        <span
          className={cn(
            'ml-auto inline-flex items-center gap-1 text-xs',
            save.isError ? 'text-rose-600' : 'text-zinc-400',
          )}
          aria-live="polite"
        >
          {save.isError ? (
            'Kaydedilemedi'
          ) : pending ? (
            'Kaydediliyor…'
          ) : lastSaved.current ? (
            <>
              <Check className="size-3" /> Kaydedildi
            </>
          ) : null}
        </span>
        <IconButton icon={X} label="Notu kapat" onClick={onClose} className="-my-2 -mr-2" />
      </div>
      <NotePlanner day={date}>
        {(itemAction) => (
          <MarkdownField
            ref={field}
            itemAction={itemAction}
            id={`note-${date}`}
            value={body}
            onChange={setBody}
            onCommit={commit}
            rows={5}
            placeholder="Bu günle ilgili notlar, fikirler, toplantı özetleri… (- [ ] ile yapılacak listesi)"
            className="block w-full resize-y rounded-b-xl bg-transparent px-4 pt-2 pb-4 text-sm leading-relaxed text-zinc-800 outline-none placeholder:text-zinc-400"
            viewClassName="min-h-24 rounded-b-xl px-4 pt-2 pb-4 outline-none"
          />
        )}
      </NotePlanner>
    </section>
  )
}
