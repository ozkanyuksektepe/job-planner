import type { Project, Template } from './api'
import { addDays, formatShortDate, parseKey, relativeDayLabel, toKey } from './dates'
import { fold } from './search'
import { formatDuration } from './time'
import { normalizeTag } from './tags'

// Quick add understands a few words typed with the title:
//   dates     bugün, yarın, öbür gün / yarından sonra, weekday names (the next one),
//             15.01, 15/01/2027, 15 ocak (2027)
//   project   #web  (start of a project name, spaces ignored)
//   tags      @telefon @bekliyor  (any number)
//   priority  !yüksek !orta !düşük  or  !3 !2 !1
//   time      14:00, 9:30, saat 14, saat 9:30
//   duration  30dk, 45 dk, 1sa, 1,5 sa, 2 saat, 90 dakika
//   template  +fatura  (start of a template name, spaces ignored): the task is made from it
// The matched words are taken out of the title.
// In a long (pasted) text only the marked ones (# @ ! +) count: a "11/11" or "saat 9" in it is
// part of the text, and taking it as the date would send the task to another day.

export type ParseKind = 'date' | 'project' | 'priority' | 'time' | 'estimate' | 'template' | 'tags'

/** More words than this is a pasted text, not a typed title. */
const LONG_TEXT_WORDS = 20

export type QuickParse = {
  title: string
  date?: { key: string; label: string }
  project?: Pick<Project, 'id' | 'name' | 'color'>
  priority?: { value: number; label: string }
  time?: string
  estimate?: { minutes: number; label: string }
  template?: Pick<Template, 'id' | 'name' | 'title'>
  tags: string[]
}

/** A task title from a template and the rest of what was typed: "Fatura kes – ACME". */
export const templateTitle = (tpl: Pick<Template, 'title'>, extra: string) =>
  extra.trim() ? `${tpl.title} – ${extra.trim()}` : tpl.title

/** A name as typed after # or +: folded, without spaces. */
export const nameKey = (name: string) => fold(name).replace(/\s+/g, '')

/** Templates whose name starts with what is typed after "+" (exact match first). */
export function matchTemplates<T extends Pick<Template, 'name'>>(typed: string, templates: T[]): T[] {
  const q = nameKey(typed)
  const exact = templates.filter((t) => nameKey(t.name) === q)
  return [...exact, ...templates.filter((t) => nameKey(t.name) !== q && nameKey(t.name).startsWith(q))]
}

const WEEKDAYS = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'] // getDay() order
const MONTHS = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik']
const PRIORITY: Record<string, number> = { yuksek: 3, y: 3, '3': 3, orta: 2, o: 2, '2': 2, dusuk: 1, d: 1, '1': 1 }
const PRIORITY_LABEL = ['', 'Düşük', 'Orta', 'Yüksek']

/** Strips trailing punctuation so "yarın," still counts. */
const clean = (w: string) => fold(w).replace(/[.,;:!?]+$/, '')

/** A typed marker's word ("#web," → "web,") without the punctuation after it. */
const marked = (w: string) => w.slice(1).replace(/[.,;:!?]+$/, '')

/** "14:00" / "9:30" → "14:00" / "09:30"; null if it is not a time of day. */
function asTime(w: string): string | null {
  const m = w.match(/^(\d{1,2})(?::(\d{2}))?$/)
  if (!m) return null
  const h = +m[1]
  const min = m[2] ? +m[2] : 0
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

const HOUR_WORDS = ['sa', 'saat']
const MINUTE_WORDS = ['dk', 'dak', 'dakika']

/** "1,5" + "sa" → 90; null unless the number and unit make a duration. */
function asDuration(num: string, unit: string): number | null {
  if (!/^\d+([.,]\d+)?$/.test(num)) return null
  const n = Number(num.replace(',', '.'))
  const min = HOUR_WORDS.includes(unit) ? Math.round(n * 60) : MINUTE_WORDS.includes(unit) ? Math.round(n) : 0
  return min > 0 && min <= 24 * 60 ? min : null
}

function monthIndex(w: string): number {
  const f = clean(w)
  if (f.length < 3) return -1
  return MONTHS.findIndex((m) => m.startsWith(f))
}

/** A day/month with an optional year; without a year, the next such date from today. */
function makeDate(today: Date, day: number, month: number, year?: number): Date | null {
  const y = year ?? today.getFullYear()
  const d = new Date(y, month, day)
  if (d.getMonth() !== month || d.getDate() !== day) return null
  if (year !== undefined || d >= today) return d
  const next = new Date(y + 1, month, day)
  return next.getDate() === day ? next : null // 29 February has no next year's day
}

export function parseQuickAdd(
  text: string,
  projects: Pick<Project, 'id' | 'name' | 'color' | 'archived'>[],
  today: Date,
  ignored: ReadonlySet<ParseKind> = new Set(),
  templates: Pick<Template, 'id' | 'name' | 'title'>[] = [],
): QuickParse {
  const words = text.split(/\s+/).filter(Boolean)
  const ignore =
    words.length > LONG_TEXT_WORDS ? new Set<ParseKind>([...ignored, 'date', 'time', 'estimate']) : ignored
  const used = new Set<number>()
  const out: QuickParse = { title: '', tags: [] }

  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const f = clean(w)

    if (!out.priority && !ignore.has('priority') && w.startsWith('!') && Object.hasOwn(PRIORITY, fold(marked(w)))) {
      const value = PRIORITY[fold(marked(w))]
      out.priority = { value, label: PRIORITY_LABEL[value] }
      used.add(i)
      continue
    }

    // "14:00" (a colon is needed, "15.01" is a date) or "saat 14"
    if (!out.time && !ignore.has('time')) {
      const next = words[i + 1] ? clean(words[i + 1]) : ''
      const t = w.includes(':') ? asTime(w.replace(/[.,;!?]+$/, '')) : null
      const after = f === 'saat' && next ? asTime(next) : null
      if (t || after) {
        out.time = (t ?? after)!
        used.add(i)
        if (after) used.add(++i)
        continue
      }
    }

    // "30dk", "1,5sa" or "2 saat"
    if (!out.estimate && !ignore.has('estimate')) {
      const joined = f.match(/^(\d+(?:[.,]\d+)?)([a-z]+)$/)
      const next = words[i + 1] ? clean(words[i + 1]) : ''
      const min = joined ? asDuration(joined[1], joined[2]) : next ? asDuration(f, next) : null
      if (min) {
        out.estimate = { minutes: min, label: formatDuration(min) }
        used.add(i)
        if (!joined) used.add(++i)
        continue
      }
    }

    if (!ignore.has('tags') && w.startsWith('@')) {
      const tag = normalizeTag(marked(w))
      if (tag && (out.tags.includes(tag) || out.tags.length < 10)) {
        if (!out.tags.includes(tag)) out.tags.push(tag)
        used.add(i)
        continue
      }
    }

    if (!out.template && !ignore.has('template') && w.startsWith('+') && marked(w)) {
      const t = matchTemplates(marked(w), templates)[0]
      if (t) {
        out.template = { id: t.id, name: t.name, title: t.title }
        used.add(i)
        continue
      }
    }

    if (!out.project && !ignore.has('project') && w.startsWith('#') && marked(w)) {
      const q = fold(marked(w))
      const active = projects.filter((p) => !p.archived)
      const key = (p: { name: string }) => fold(p.name).replace(/\s+/g, '')
      const p = active.find((p) => key(p) === q) ?? active.find((p) => key(p).startsWith(q))
      if (p) {
        out.project = { id: p.id, name: p.name, color: p.color }
        used.add(i)
        continue
      }
    }

    if (out.date || ignore.has('date')) continue
    let d: Date | null = null
    let span = 1
    const next = words[i + 1] ? clean(words[i + 1]) : ''

    if (f === 'bugun') d = today
    else if (f === 'yarin') d = addDays(today, 1)
    else if (f === 'obur' && next === 'gun') [d, span] = [addDays(today, 2), 2]
    else if (f === 'yarindan' && next === 'sonra') [d, span] = [addDays(today, 2), 2]
    else if (WEEKDAYS.includes(f)) {
      const ahead = (WEEKDAYS.indexOf(f) - today.getDay() + 7) % 7 || 7
      d = addDays(today, ahead)
    } else {
      const m = f.match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?$/)
      if (m) d = makeDate(today, +m[1], +m[2] - 1, m[3] ? +m[3] : undefined)
      else if (/^\d{1,2}$/.test(f) && words[i + 1] && monthIndex(words[i + 1]) >= 0) {
        const yearWord = words[i + 2] ? clean(words[i + 2]) : ''
        const year = /^\d{4}$/.test(yearWord) ? +yearWord : undefined
        d = makeDate(today, +f, monthIndex(words[i + 1]), year)
        span = year ? 3 : 2
      }
    }

    if (d) {
      out.date = { key: toKey(d), label: relativeDayLabel(d) ?? formatShortDate(d) }
      for (let k = 0; k < span; k++) used.add(i + k)
      i += span - 1
    }
  }

  out.title = words.filter((_, i) => !used.has(i)).join(' ')
  return out
}

/** Today at local midnight. */
export const startOfToday = () => {
  const n = new Date()
  return parseKey(toKey(n))!
}
