import { useId, useState } from 'react'
import type { RepeatRule, Task } from '../lib/api'
import { parseKey } from '../lib/dates'
import { WEEKDAY_SHORT, describeRule, isoWeekday, monthWeekOf, presetRules, ruleKey, ruleOf } from '../lib/tasks'
import { Button, cn, fieldClass, labelClass } from './ui'

const CUSTOM = 'custom'

/**
 * Repeat choice: ready-made rules for the task's day, or "Özel…" for every N days / weeks /
 * months, chosen weekdays and a weekday of the month. Changing or ending a series removes its
 * later occurrences that were not started yet.
 */
export default function RepeatField({
  task,
  onChange,
  pending,
}: {
  task: Task
  onChange: (r: RepeatRule | null) => void
  pending: boolean
}) {
  const day = parseKey(task.plan_date)
  const current = ruleOf(task)
  // An occurrence moved off its weekday / day of month still shows its series' rule.
  const seriesDay = parseKey(task.repeat_start) ?? day
  const [custom, setCustom] = useState(false)

  const presets = day ? presetRules(day) : []
  const currentKey = current ? ruleKey(current) : ''
  const options = presets.map((r) => ({ key: ruleKey(r), rule: r, label: describeRule(r, day!) }))
  if (current) {
    const label = describeRule(current, seriesDay ?? day!)
    const i = options.findIndex((o) => o.key === currentKey)
    if (i >= 0) options[i] = { ...options[i], label }
    else options.unshift({ key: currentKey, rule: current, label })
  }

  return (
    <>
      <div>
        <label className={labelClass} htmlFor={`repeat-${task.id}`}>
          Tekrar
        </label>
        <select
          id={`repeat-${task.id}`}
          value={custom ? CUSTOM : currentKey}
          disabled={!day || pending}
          onChange={(e) => {
            const v = e.target.value
            if (v === CUSTOM) return setCustom(true)
            setCustom(false)
            onChange(v ? options.find((o) => o.key === v)!.rule : null)
          }}
          title={
            !day
              ? 'Tekrar için önce bir tarih seçin'
              : current
                ? 'Değiştirmek veya durdurmak bu görevden sonraki, başlanmamış tekrarları siler; üzerinde değişiklik yaptıklarınız çöp kutusuna taşınır'
                : undefined
          }
          className={fieldClass}
        >
          <option value="">{current ? 'Tekrarı durdur' : 'Tekrarlanmaz'}</option>
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
          {day && <option value={CUSTOM}>Özel…</option>}
        </select>
      </div>
      {custom && day && (
        <CustomRule
          day={day}
          initial={current}
          pending={pending}
          onCancel={() => setCustom(false)}
          onApply={(r) => {
            setCustom(false)
            onChange(r)
          }}
        />
      )}
    </>
  )
}

type Unit = 'day' | 'week' | 'month' | 'year'
const UNITS: { unit: Unit; label: string }[] = [
  { unit: 'day', label: 'günde' },
  { unit: 'week', label: 'haftada' },
  { unit: 'month', label: 'ayda' },
  { unit: 'year', label: 'yılda' },
]

function unitOf(r: RepeatRule | null): { unit: Unit; n: number } {
  if (!r) return { unit: 'week', n: 1 }
  switch (r.repeat) {
    case 'daily':
      return { unit: 'day', n: r.interval }
    case 'weekdays':
    case 'weekly':
      return { unit: 'week', n: r.repeat === 'weekly' ? r.interval : 1 }
    case 'monthly':
      return r.interval % 12 === 0 ? { unit: 'year', n: r.interval / 12 } : { unit: 'month', n: r.interval }
  }
}

/** The "Özel…" editor: "Her [N] [gün|hafta|ay|yıl]" plus weekdays or the day of the month. */
function CustomRule({
  day,
  initial,
  pending,
  onApply,
  onCancel,
}: {
  day: Date
  initial: RepeatRule | null
  pending: boolean
  onApply: (r: RepeatRule) => void
  onCancel: () => void
}) {
  const start = unitOf(initial)
  const [unit, setUnit] = useState<Unit>(start.unit)
  const [n, setN] = useState(start.n)
  const own = isoWeekday(day)
  const [weekdays, setWeekdays] = useState<number[]>(
    initial?.repeat === 'weekdays'
      ? [1, 2, 3, 4, 5]
      : initial?.repeat === 'weekly' && initial.weekdays.length
        ? initial.weekdays
        : [own],
  )
  const { week, isLast } = monthWeekOf(day)
  const radioName = useId()
  const [monthWeek, setMonthWeek] = useState<number | null>(initial?.repeat === 'monthly' ? initial.month_week : null)

  const max = unit === 'year' ? 8 : 99
  const count = Math.min(Math.max(1, n || 1), max)
  const rule: RepeatRule =
    unit === 'day'
      ? { repeat: 'daily', interval: count, weekdays: [], month_week: null }
      : unit === 'week'
        ? { repeat: 'weekly', interval: count, weekdays: weekdays.length ? weekdays : [own], month_week: null }
        : {
            repeat: 'monthly',
            interval: unit === 'year' ? count * 12 : count,
            weekdays: [],
            month_week: unit === 'month' ? monthWeek : null,
          }

  const toggleDay = (d: number) =>
    setWeekdays((ws) => (ws.includes(d) ? (ws.length > 1 ? ws.filter((x) => x !== d) : ws) : [...ws, d].sort()))

  const monthChoices: { value: number | null; label: string }[] = [{ value: null, label: describeRule({ repeat: 'monthly', interval: 1, weekdays: [], month_week: null }, day).replace('Her ayın', 'Ayın') }]
  if (week <= 4) monthChoices.push({ value: week, label: describeRule({ repeat: 'monthly', interval: 1, weekdays: [], month_week: week }, day).replace('Her ayın', 'Ayın') })
  if (isLast) monthChoices.push({ value: -1, label: describeRule({ repeat: 'monthly', interval: 1, weekdays: [], month_week: -1 }, day).replace('Her ayın', 'Ayın') })

  return (
    <div className="col-span-full space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-700">
        <span>Her</span>
        <input
          type="number"
          min={1}
          max={max}
          value={n}
          aria-label="Kaç"
          onChange={(e) => setN(Number(e.target.value))}
          className={cn(fieldClass, 'w-16! text-center')}
        />
        <select
          value={unit}
          aria-label="Birim"
          onChange={(e) => setUnit(e.target.value as Unit)}
          className={cn(fieldClass, 'w-auto!')}
        >
          {UNITS.map((u) => (
            <option key={u.unit} value={u.unit}>
              {u.label}
            </option>
          ))}
        </select>
        <span>bir</span>
      </div>

      {unit === 'week' && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Günler">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={weekdays.includes(d)}
              onClick={() => toggleDay(d)}
              className={cn(
                'h-8 w-11 rounded-md border text-xs font-medium transition-colors',
                weekdays.includes(d)
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300',
              )}
            >
              {WEEKDAY_SHORT[d]}
            </button>
          ))}
        </div>
      )}

      {unit === 'month' && (
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-zinc-700">
          {monthChoices.map((c) => (
            <label key={String(c.value)} className="flex items-center gap-2">
              <input
                type="radio"
                name={radioName}
                checked={monthWeek === c.value}
                onChange={() => setMonthWeek(c.value)}
                className="accent-zinc-900"
              />
              {c.label}
            </label>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-zinc-500">{describeRule(rule, day)}</span>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Vazgeç
          </Button>
          <Button size="sm" variant="primary" disabled={pending} onClick={() => onApply(rule)}>
            Uygula
          </Button>
        </div>
      </div>
    </div>
  )
}
