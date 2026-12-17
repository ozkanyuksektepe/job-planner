import type { Project } from './api'
import { addDays, formatShortDate, parseKey, relativeDayLabel, toKey } from './dates'
import { fold } from './search'

// Quick add understands a few words typed with the title:
//   dates     bugün, yarın, öbür gün / yarından sonra, weekday names (the next one),
//             15.01, 15/01/2027, 15 ocak (2027)
//   project   #web  (start of a project name, spaces ignored)
//   priority  !yüksek !orta !düşük  or  !3 !2 !1
// The matched words are taken out of the title.

export type ParseKind = 'date' | 'project' | 'priority'

export type QuickParse = {
  title: string
  date?: { key: string; label: string }
  project?: Pick<Project, 'id' | 'name' | 'color'>
  priority?: { value: number; label: string }
}

const WEEKDAYS = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'] // getDay() order
const MONTHS = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik']
const PRIORITY: Record<string, number> = { yuksek: 3, y: 3, '3': 3, orta: 2, o: 2, '2': 2, dusuk: 1, d: 1, '1': 1 }
const PRIORITY_LABEL = ['', 'Düşük', 'Orta', 'Yüksek']

/** Strips trailing punctuation so "yarın," still counts. */
const clean = (w: string) => fold(w).replace(/[.,;:!?]+$/, '')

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
  if (year === undefined && d < today) d.setFullYear(y + 1)
  return d
}

export function parseQuickAdd(
  text: string,
  projects: Pick<Project, 'id' | 'name' | 'color' | 'archived'>[],
  today: Date,
  ignore: ReadonlySet<ParseKind> = new Set(),
): QuickParse {
  const words = text.split(/\s+/).filter(Boolean)
  const used = new Set<number>()
  const out: QuickParse = { title: '' }

  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const f = clean(w)

    if (!out.priority && !ignore.has('priority') && w.startsWith('!') && PRIORITY[fold(w.slice(1))]) {
      const value = PRIORITY[fold(w.slice(1))]
      out.priority = { value, label: PRIORITY_LABEL[value] }
      used.add(i)
      continue
    }

    if (!out.project && !ignore.has('project') && w.startsWith('#') && w.length > 1) {
      const q = fold(w.slice(1))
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
