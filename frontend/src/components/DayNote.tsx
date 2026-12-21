import { useEffect, useRef, useState } from 'react'
import { Check, NotebookPen } from 'lucide-react'
import { useDayNote, useSaveNote } from '../lib/hooks'
import { cn } from './ui'

/** The day's free-text note; saves itself shortly after typing stops. */
export default function DayNote({ date }: { date: string }) {
  const { data: note, isPending } = useDayNote(date)
  if (isPending || !note) {
    return <div className="h-36 animate-pulse rounded-xl border border-zinc-200/80 bg-zinc-50" />
  }
  return <NoteEditor key={date} date={date} initial={note.body} />
}

function NoteEditor({ date, initial }: { date: string; initial: string }) {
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

  // Opened as /gun/…#gunun-notu (from the notes page): bring the note into view, ready to type.
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (window.location.hash !== '#gunun-notu') return
    area.current?.scrollIntoView({ block: 'center' })
    area.current?.focus({ preventScroll: true })
  }, [])

  const pending = save.isPending || body !== lastSaved.current

  return (
    <section className="rounded-xl border border-zinc-200/80 bg-white shadow-card transition focus-within:border-zinc-300 focus-within:ring-4 focus-within:ring-zinc-900/5">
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
      </div>
      <textarea
        ref={area}
        id={`note-${date}`}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onBlur={commit}
        rows={5}
        placeholder="Bu günle ilgili notlar, fikirler, toplantı özetleri…"
        className="block w-full resize-y rounded-b-xl bg-transparent px-4 pt-2 pb-4 text-sm leading-relaxed text-zinc-800 outline-none placeholder:text-zinc-400"
      />
    </section>
  )
}
