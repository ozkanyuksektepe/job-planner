import { Check } from 'lucide-react'

/** App mark: a small dark tile with a check. */
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white shadow-xs"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Check style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={3} />
    </span>
  )
}
