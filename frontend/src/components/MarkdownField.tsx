import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { hasTable, renderMarkdown, toggleChecklistLine, type MarkdownOptions } from '../lib/markdown'
import { pasteFormatted } from '../lib/paste'
import { cn } from './ui'

type Props = {
  id: string
  value: string
  onChange: (v: string) => void
  /** Called when editing ends (focus leaves the text box). */
  onCommit: () => void
  placeholder: string
  rows?: number
  /** Classes of the text box. */
  className?: string
  /** Classes of the rendered view. */
  viewClassName?: string
  /** See renderMarkdown. */
  itemAction?: MarkdownOptions['itemAction']
}

export type MarkdownFieldHandle = { edit: () => void; textarea: HTMLTextAreaElement | null }

/**
 * Text that is written as Markdown and read rendered: shown rendered while not being edited,
 * a click (anywhere but a link or checkbox) or focus switches to the text box. Checklist boxes
 * can be ticked in the rendered view.
 */
const MarkdownField = forwardRef<MarkdownFieldHandle, Props>(function MarkdownField(
  { id, value, onChange, onCommit, placeholder, rows = 3, className, viewClassName, itemAction },
  ref,
) {
  const [editing, setEditing] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const edit = () => {
    setEditing(true)
    requestAnimationFrame(() => {
      const el = area.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    })
  }
  useImperativeHandle(ref, () => ({ edit, textarea: area.current }))

  if (editing || !value.trim()) {
    return (
      <>
      <textarea
        onPaste={pasteFormatted}
        ref={area}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false)
          onCommit()
        }}
        onKeyDown={(e) => {
          // Esc leaves the box and shows the rendered text.
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        rows={Math.max(rows, Math.min(14, value.split('\n').length + 1))}
        placeholder={placeholder}
        className={className}
      />
      {hasTable(value) && <TablePreview value={value} className={viewClassName} />}
      </>
    )
  }

  return (
    <div
      id={id}
      role="button"
      tabIndex={0}
      aria-label="Düzenlemek için tıklayın"
      title="Düzenlemek için tıklayın"
      onClick={(e) => {
        if (window.getSelection()?.toString()) return // selecting text to copy
        if ((e.target as Element).closest('a, input, button')) return
        edit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) {
          e.preventDefault()
          edit()
        }
      }}
      className={cn('md cursor-text', viewClassName)}
    >
      {renderMarkdown(value, {
        // Saved by the owner's autosave, like typing.
        itemAction,
        onToggle: (line) => onChange(toggleChecklistLine(value, line)),
      })}
    </div>
  )
})

export default MarkdownField

/** A table is hard to read as typed, so it is shown rendered under the box while editing. */
export function TablePreview({ value, className }: { value: string; className?: string }) {
  return (
    <div className={cn('md border-t border-dashed border-zinc-200', className)}>
      <span className="block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Önizleme</span>
      {renderMarkdown(value, { plainLinks: true })}
    </div>
  )
}

/** One line under a Markdown box saying what it understands. */
export function MarkdownHint({ className }: { className?: string }) {
  return (
    <p className={cn('text-[11px] text-zinc-400', className)}>
      <code>**kalın**</code> · <code>*italik*</code> · <code>- liste</code> · <code>- [ ] yapılacak</code> ·{' '}
      <code>[bağlantı](https://…)</code> · <code># başlık</code>
    </p>
  )
}
