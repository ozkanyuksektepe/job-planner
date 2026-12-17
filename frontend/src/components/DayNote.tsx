import { useEffect, useRef, useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { useDayNote, useSaveNote } from '../lib/hooks'

/** The day's free-text note; saves itself shortly after typing stops. */
export default function DayNote({ date }: { date: string }) {
  const { data: note, isPending } = useDayNote(date)
  if (isPending || !note) {
    return <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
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

  const status = save.isError
    ? 'Kaydedilemedi'
    : save.isPending || body !== lastSaved.current
      ? 'Kaydediliyor…'
      : lastSaved.current
        ? 'Kaydedildi'
        : ''

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
        <NotebookPen className="size-4 text-slate-400" />
        <label htmlFor={`note-${date}`} className="text-sm font-medium text-slate-700">
          Günün notu
        </label>
        <span className={`ml-auto text-xs ${save.isError ? 'text-rose-600' : 'text-slate-400'}`}>{status}</span>
      </div>
      <textarea
        id={`note-${date}`}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onBlur={commit}
        rows={5}
        placeholder="Bu günle ilgili notlar, fikirler, toplantı özetleri…"
        className="block w-full resize-y rounded-b-xl bg-transparent px-4 py-3 text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400"
      />
    </section>
  )
}
