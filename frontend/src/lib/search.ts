// Mirrors store.Fold on the backend: Turkish-aware lowercase without diacritics.
// Folds one character at a time so indexes in the folded text match the original.
const MAP: Record<string, string> = { ı: 'i', ş: 's', ç: 'c', ğ: 'g', ö: 'o', ü: 'u', â: 'a', î: 'i', û: 'u' }

function foldChar(c: string): string {
  const l = c.toLocaleLowerCase('tr')
  const one = l.length === c.length ? l : c.toLowerCase().slice(0, c.length)
  return MAP[one] ?? one
}

export function fold(s: string): string {
  let out = ''
  for (let i = 0; i < s.length; i++) out += foldChar(s[i])
  return out
}

export function searchTerms(q: string): string[] {
  return fold(q).split(/\s+/).filter(Boolean)
}

export type Part = { text: string; hit: boolean }

/** Splits text into plain and matching parts for highlighting. */
export function highlightParts(text: string, terms: string[]): Part[] {
  if (!terms.length) return [{ text, hit: false }]
  const f = fold(text)
  const marks = new Array<boolean>(text.length).fill(false)
  for (const t of terms) {
    let i = f.indexOf(t)
    while (i !== -1) {
      for (let k = i; k < i + t.length; k++) marks[k] = true
      i = f.indexOf(t, i + t.length)
    }
  }
  const parts: Part[] = []
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1]
    if (last && last.hit === marks[i]) last.text += text[i]
    else parts.push({ text: text[i], hit: marks[i] })
  }
  return parts
}

/** A window of text around the first match, with ellipses where cut. */
export function snippet(text: string, terms: string[], radius = 90): string {
  const f = fold(text)
  const first = Math.min(...terms.map((t) => f.indexOf(t)).filter((i) => i >= 0))
  if (!Number.isFinite(first) || text.length <= radius * 2) return text
  const start = Math.max(0, first - radius)
  const end = Math.min(text.length, first + radius)
  return (start > 0 ? '…' : '') + text.slice(start, end).trim() + (end < text.length ? '…' : '')
}
