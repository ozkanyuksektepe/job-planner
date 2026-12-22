// Shared building blocks so every page speaks the same visual language.
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ---- buttons ----

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost'
type Size = 'sm' | 'md'

const variants: Record<Variant, string> = {
  primary: 'bg-zinc-900 text-white shadow-xs hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 disabled:shadow-none',
  secondary: 'border border-zinc-200 bg-white text-zinc-700 shadow-xs hover:bg-zinc-50 hover:text-zinc-900',
  ghost: 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
  danger: 'bg-rose-600 text-on-color shadow-xs hover:bg-rose-700',
  'danger-ghost': 'text-rose-600 hover:bg-rose-50',
}
const sizes: Record<Size, string> = {
  sm: 'h-7 gap-1.5 rounded-md px-2.5 text-xs',
  md: 'h-9 gap-2 rounded-lg px-3.5 text-sm',
}

export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', extra?: string) {
  return cn(
    'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    extra,
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  icon?: LucideIcon
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...rest}>
      {Icon && <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} />}
      {children}
    </button>
  )
})

/** Square icon-only button; always pass a label. */
export function IconButton({
  icon: Icon,
  label,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      <Icon className="size-4" />
    </button>
  )
}

export type ViewOption<V extends string> = { value: V; label: string; title: string; icon?: LucideIcon }

/** Segmented control that switches how a page shows its content. */
export function ViewSwitch<V extends string>({
  value,
  options,
  onChange,
}: {
  value: V
  options: ViewOption<V>[]
  onChange: (v: V) => void
}) {
  return (
    <div role="radiogroup" aria-label="Görünüm" className="flex rounded-lg bg-zinc-100 p-0.5">
      {options.map(({ value: v, label, title, icon: Icon }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          title={title}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors',
            value === v ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-800',
          )}
        >
          {Icon && <Icon className="size-3.5" />}
          {label}
        </button>
      ))}
    </div>
  )
}

// ---- form fields ----

export const fieldClass =
  'h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 shadow-xs outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/5'

export const textareaClass =
  'w-full resize-y rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm leading-relaxed text-zinc-900 shadow-xs outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/5'

export const labelClass = 'mb-1.5 block text-xs font-medium text-zinc-500'

// ---- layout pieces ----

/** Page column with consistent width and padding. `split` leaves room for `Columns`. */
export function Page({ children, wide, split }: { children: ReactNode; wide?: boolean; split?: boolean }) {
  return (
    <div
      className={cn(
        'mx-auto px-6 pt-10 pb-16 sm:px-10',
        split ? 'max-w-6xl' : wide ? 'max-w-5xl' : 'max-w-3xl',
      )}
    >
      {children}
    </div>
  )
}

/**
 * Main column with a narrower side column next to it once the page is wide enough (container query,
 * so a collapsed sidebar counts); below that the side column follows the main one. The side column
 * stays in view while the main one scrolls. Without `aside` only `main` is drawn.
 */
export function Columns({ main, aside }: { main: ReactNode; aside?: ReactNode }) {
  if (!aside) return <div className="space-y-6">{main}</div>
  return (
    <div className="@container">
      <div className="space-y-6 @5xl:grid @5xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] @5xl:items-start @5xl:gap-10 @5xl:space-y-0">
        <div className="min-w-0 space-y-6">{main}</div>
        <aside className="min-w-0 space-y-6 @5xl:sticky @5xl:top-6 @5xl:-m-1 @5xl:max-h-[calc(100dvh-3rem)] @5xl:overflow-y-auto @5xl:p-1">
          {aside}
        </aside>
      </div>
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end gap-x-6 gap-y-4">
      <div className="mr-auto min-w-0">
        {eyebrow && <div className="mb-1.5 text-[13px] font-medium text-zinc-500">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-zinc-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-xl border border-zinc-200/80 bg-white shadow-card', className)}>{children}</div>
}

/** Small uppercase heading above a group. */
export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2 className={cn('text-[11px] font-semibold tracking-wider text-zinc-400 uppercase', className)}>{children}</h2>
  )
}

/**
 * An empty list or page: a small drawing (a task card with the given icon as a badge), what
 * is missing, and what to do next. tone "success" is for "nothing left to do".
 */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  tone = 'accent',
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
  action?: ReactNode
  tone?: 'accent' | 'success'
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-zinc-200 px-6 py-12 text-center">
      <EmptyDrawing icon={Icon} tone={tone} />
      <h3 className="text-[15px] font-semibold text-zinc-900">{title}</h3>
      {children && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-zinc-500">{children}</p>}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  )
}

/** Two tilted cards behind a blank task card, with the icon as a badge and a few sparkles. */
function EmptyDrawing({ icon: Icon, tone }: { icon: LucideIcon; tone: 'accent' | 'success' }) {
  const line = (w: string, check = false) => (
    <span className="flex items-center gap-1.5">
      <span
        className={cn(
          'size-2.5 shrink-0 rounded-full border',
          check ? 'border-emerald-500 bg-emerald-500' : 'border-zinc-300',
        )}
      />
      <span className={cn('h-1.5 rounded-full bg-zinc-200', w)} />
    </span>
  )
  return (
    <div aria-hidden className="relative mb-6 h-[4.5rem] w-28">
      <span className="absolute inset-x-4 top-0 h-16 -rotate-[7deg] rounded-xl border border-zinc-200 bg-zinc-50" />
      <span className="absolute inset-x-4 top-0 h-16 rotate-[7deg] rounded-xl border border-zinc-200 bg-zinc-50" />
      <span className="absolute inset-x-2.5 top-1 flex h-16 flex-col justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 shadow-card">
        {line('w-12', tone === 'success')}
        {line('w-9', tone === 'success')}
        {line('w-14')}
      </span>
      <span
        className={cn(
          'absolute -right-1 -bottom-2 flex size-9 items-center justify-center rounded-full text-on-color shadow-card ring-4 ring-white',
          tone === 'success' ? 'bg-emerald-500' : 'bg-accent-600',
        )}
      >
        <Icon className="size-4" strokeWidth={2.25} />
      </span>
      <span className="absolute -top-1 -left-1 size-1.5 rounded-full bg-accent-200" />
      <span className="absolute top-3 -right-2 size-1 rounded-full bg-accent-200" />
      <span className="absolute bottom-1 -left-3 size-1 rounded-full bg-zinc-300" />
    </div>
  )
}

export function Spinner({ label = 'Yükleniyor…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-500" />
      {label}
    </div>
  )
}

/** Thin progress bar; color defaults to the accent. */
export function ProgressBar({ value, color, className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-zinc-100', className)}>
      <div
        className="h-full rounded-full bg-accent-500 transition-[width] duration-500"
        style={{ width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color }}
      />
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-zinc-200 bg-white px-1 font-sans text-[10px] font-medium text-zinc-400">
      {children}
    </kbd>
  )
}
