import { useId, useState } from 'react'
import { X } from 'lucide-react'
import { useTags } from '../lib/hooks'
import { normalizeTag } from '../lib/tags'
import { toast } from '../lib/toast'
import { cn } from './ui'

/**
 * Tags as chips with a text box: Enter or a comma adds, Backspace on the empty box removes the
 * last one. Tags already in use are suggested.
 */
export default function TagInput({
  id,
  value,
  onChange,
}: {
  id: string
  value: string[]
  onChange: (tags: string[]) => void
}) {
  const [text, setText] = useState('')
  const listId = useId()
  const { data: known } = useTags()

  const add = (raw: string) => {
    if (!raw.trim()) return setText('')
    const tag = normalizeTag(raw)
    if (!tag) return toast({ message: 'Etiket yalnızca harf, rakam, - _ . içerebilir (en fazla 32)' })
    setText('')
    if (value.includes(tag)) return
    if (value.length >= 10) return toast({ message: 'Bir görevde en fazla 10 etiket olur' })
    onChange([...value, tag].sort())
  }

  return (
    <div
      className={cn(
        'flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 shadow-xs',
        'focus-within:border-zinc-400 focus-within:ring-4 focus-within:ring-zinc-900/5',
      )}
    >
      {value.map((t) => (
        <span key={t} className="inline-flex h-6 items-center gap-1 rounded-md bg-zinc-100 pr-1 pl-2 text-xs font-medium text-zinc-700">
          @{t}
          <button
            type="button"
            onClick={() => onChange(value.filter((x) => x !== t))}
            className="flex size-4 items-center justify-center rounded text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
            aria-label={`${t} etiketini kaldır`}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        list={listId}
        value={text}
        onChange={(e) => {
          const v = e.target.value
          if (v.endsWith(',')) add(v.slice(0, -1))
          else setText(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            add(text)
          } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={() => add(text)}
        placeholder={value.length ? '' : 'telefon, bekliyor…'}
        autoComplete="off"
        className="h-6 min-w-24 flex-1 bg-transparent px-1 text-sm text-zinc-900 outline-none placeholder:text-zinc-400"
      />
      <datalist id={listId}>
        {known
          ?.filter((k) => !value.includes(k.tag))
          .map((k) => (
            <option key={k.tag} value={k.tag} />
          ))}
      </datalist>
    </div>
  )
}
