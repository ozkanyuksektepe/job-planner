// Turns text picked in a note into tasks. No React here, so it can be tested on its own.

/** The server's limit is 500 characters; a title past this is unreadable in a list anyway. */
export const TITLE_MAX = 200

const LEAD_RE = /^(?:[-*+•–—☐☑✓]\s+|\d{1,3}[.)]\s+|\[[ xX]?\]\s*)+/

/** One task per non-empty line of a selection, without the list marks typed in front. */
export function linesToTitles(text: string): string[] {
  return text
    .split(/\r\n?|\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim().replace(LEAD_RE, '').trim())
    .filter((l) => /[\p{L}\p{N}]/u.test(l))
}

/** A line too long for a title is cut at a word; the whole of it goes to the description. */
export function toTask(line: string): { title: string; description?: string } {
  if (line.length <= TITLE_MAX) return { title: line }
  const cut = line.slice(0, TITLE_MAX - 1)
  const space = cut.lastIndexOf(' ')
  return { title: `${(space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()}…`, description: line }
}
