import { Moon, Sun } from 'lucide-react'
import { setTheme, useTheme, type Theme } from '../lib/theme'
import { cn } from './ui'

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

/** Light | Dark switch; a pill slides under the active side. */
export default function ThemeToggle({ className, compact }: { className?: string; compact?: boolean }) {
  const [theme] = useTheme()

  // In the collapsed sidebar: one button showing the current theme, switching to the other.
  if (compact) {
    const next = theme === 'dark' ? 'light' : 'dark'
    const Icon = theme === 'dark' ? Moon : Sun
    return (
      <button
        onClick={() => setTheme(next)}
        className={cn(
          'flex h-8 w-full items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 hover:text-zinc-900',
          className,
        )}
        aria-label={next === 'dark' ? 'Koyu temaya geç' : 'Açık temaya geç'}
        title={next === 'dark' ? 'Dark' : 'Light'}
      >
        <Icon className="size-4" />
      </button>
    )
  }

  return (
    <div
      role="radiogroup"
      aria-label="Tema"
      className={cn('relative grid h-8 grid-cols-2 rounded-lg bg-zinc-100 p-0.5', className)}
    >
      <span
        aria-hidden
        className={cn(
          'absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-white shadow-xs ring-1 ring-zinc-200/80 transition-transform duration-200 ease-out dark:bg-zinc-200 dark:ring-zinc-300/60',
          theme === 'dark' && 'translate-x-full',
        )}
      />
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = theme === value
        return (
          <button
            key={value}
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={cn(
              'relative z-10 flex items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
              active ? 'text-zinc-900' : 'text-zinc-500 hover:text-zinc-800',
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        )
      })}
    </div>
  )
}
