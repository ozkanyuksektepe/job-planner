import { NOTE_SORTS, type NoteSort } from '../lib/notes'
import { fieldClass } from './ui'

export default function NoteSortSelect({
  value,
  onChange,
  byProject = true,
}: {
  value: NoteSort
  onChange: (s: NoteSort) => void
  /** Offer ordering by project (pointless in a single project's list). */
  byProject?: boolean
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as NoteSort)}
      aria-label="Sıralama"
      title="Sıralama"
      className={`${fieldClass} !w-auto`}
    >
      {NOTE_SORTS.filter((s) => byProject || s.value !== 'project').map((s) => (
        <option key={s.value} value={s.value}>
          {s.label}
        </option>
      ))}
    </select>
  )
}
