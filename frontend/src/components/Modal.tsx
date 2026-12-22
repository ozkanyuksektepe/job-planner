import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button, IconButton, cn } from './ui'

/** Native <dialog> modal: focus trap, Esc and backdrop click close it. */
export default function Modal({
  open,
  onClose,
  title,
  description,
  wide,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      // showModal focuses the close button, and React's autoFocus ran while the dialog was still
      // hidden: start in the form's first text field instead.
      d.querySelector<HTMLInputElement>('form input:not([type]), form input[type="text"]')?.focus()
    }
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        'm-auto rounded-2xl border border-zinc-200/80 bg-white p-0 shadow-pop backdrop:bg-zinc-950/25 backdrop:backdrop-blur-[2px]',
        wide ? 'w-[min(44rem,calc(100vw-2rem))]' : 'w-[min(30rem,calc(100vw-2rem))]',
      )}
    >
      {open && (
        <div className="p-6">
          <div className="mb-5 flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-zinc-900">{title}</h2>
              {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
            </div>
            <IconButton icon={X} label="Kapat" onClick={onClose} className="-mt-1 -mr-2" />
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: ReactNode
  confirmLabel: string
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="text-sm leading-relaxed text-zinc-600">{message}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Vazgeç
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}
