import { useRef, useState } from 'react'
import { parseKey } from '../lib/dates'

/**
 * A date field that reports a whole date only. A date picked from the calendar counts at once;
 * while one is typed the browser reports every half-typed step as a date of its own ("1" of "15"
 * is the 1st, "20" of "2027" the year 20), so typing counts on Enter or on leaving the field.
 */
export default function DateInput({
  id,
  value,
  onSave,
  saveOnBlur = true,
  className,
  title,
}: {
  id?: string
  value: string | null
  onSave: (day: string) => void
  /** Off where a date acts right away: then only Enter confirms a typed one. */
  saveOnBlur?: boolean
  className?: string
  title?: string
}) {
  const [draft, setDraft] = useState(value ?? '')
  const [prev, setPrev] = useState(value)
  if (prev !== value) {
    setPrev(value)
    setDraft(value ?? '')
  }
  const typing = useRef(false)

  const commit = (day: string) => {
    typing.current = false
    if (day === (value ?? '')) return
    // A year such as 0026 is a slip, not a plan.
    if (parseKey(day) && day >= '1900') onSave(day)
    else setDraft(value ?? '')
  }

  return (
    <input
      id={id}
      type="date"
      value={draft}
      title={title}
      onPointerDown={() => (typing.current = false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit(e.currentTarget.value)
        } else if (e.key !== 'Tab' && e.key !== 'Escape') typing.current = true
      }}
      onChange={(e) => {
        setDraft(e.target.value)
        if (!typing.current && e.target.value) commit(e.target.value)
      }}
      onBlur={(e) => saveOnBlur && commit(e.target.value)}
      className={className}
    />
  )
}
