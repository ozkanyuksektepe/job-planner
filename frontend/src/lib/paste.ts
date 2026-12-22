// Pasting formatted content (a table from Excel, a list from a web page or Word) into a Markdown
// text box: the clipboard's HTML is turned into the Markdown that renders the same structure.
// Everything else is left to the browser's own paste.

import type { ClipboardEvent } from 'react'

const STRUCTURE = 'table, h1, h2, h3, h4, h5, h6, ul, ol, a[href], blockquote, pre, strong, b, em, i, s, del'
const SKIP = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'HEAD', 'TEMPLATE', 'COLGROUP', 'NOSCRIPT'])
const BLOCKS = new Set(['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'FIGURE', 'DL', 'DT', 'DD', 'TR', 'CAPTION'])

/** Puts a mark around the text, keeping outer spaces outside and marking each line on its own. */
function wrap(s: string, mark: string): string {
  return s
    .split('\n')
    .map((line) => {
      const [, before, core, after] = line.match(/^([\s\u00a0]*)([\s\S]*?)([\s\u00a0]*)$/)!
      return core ? `${before}${mark}${core}${mark}${after}` : line
    })
    .join('\n')
}

/** Tidies converted text: no stray spaces from the HTML's own indentation, one blank line at most. */
function tidy(s: string): string {
  return s
    .split('\n')
    .map((l) => l.replace(/^ (?! )/, '').replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '')
}

const children = (el: Node, pre: boolean) => Array.from(el.childNodes, (c) => convert(c, pre)).join('')

function convert(node: Node, pre: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? ''
    return pre ? text : text.replace(/[ \t\r\n]+/g, ' ')
  }
  if (!(node instanceof HTMLElement)) return ''
  const tag = node.tagName
  if (SKIP.has(tag) || node.style.display === 'none') return ''
  const keep = pre || node.style.whiteSpace.startsWith('pre')

  switch (tag) {
    case 'BR':
      return '\n'
    case 'HR':
      return '\n\n---\n\n'
    case 'IMG':
      return node.getAttribute('alt') ?? ''
    case 'INPUT':
      return node.getAttribute('type') === 'checkbox' ? ((node as HTMLInputElement).checked ? '[x] ' : '[ ] ') : ''
    case 'TABLE':
      return table(node as HTMLTableElement)
    case 'UL':
    case 'OL':
      return `\n\n${list(node, 0)}\n\n`
    case 'PRE':
      return `\n\n\`\`\`\n${(node.textContent ?? '').replace(/\n$/, '')}\n\`\`\`\n\n`
    case 'BLOCKQUOTE':
      return `\n\n${tidy(children(node, keep))
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')}\n\n`
  }

  let s = children(node, keep)
  const heading = tag.match(/^H([1-6])$/)
  if (heading) {
    const title = s.replace(/\s+/g, ' ').trim()
    return title ? `\n\n${'#'.repeat(Math.min(3, Number(heading[1])))} ${title}\n\n` : ''
  }
  if (tag === 'A') {
    const href = node.getAttribute('href') ?? ''
    const label = s.replace(/\s+/g, ' ').trim()
    if (!/^(https?:\/\/|mailto:)/i.test(href) || !label) return s
    return label === href ? href : `[${label.replace(/[[\]]/g, '')}](${href.replace(/\s/g, '%20').replace(/\)/g, '%29')})`
  }
  if (tag === 'CODE') return s.includes('\n') ? s : wrap(s, '`')

  // Google Docs and Word mark weight and slant with styles (and wrap everything in a normal-weight <b>).
  const { fontWeight, fontStyle, textDecoration } = node.style
  const bold = fontWeight ? fontWeight === 'bold' || Number(fontWeight) >= 600 : tag === 'B' || tag === 'STRONG'
  if (bold && !s.includes('**')) s = wrap(s, '**')
  if (fontStyle === 'italic' || (!fontStyle && (tag === 'I' || tag === 'EM'))) s = wrap(s, '*')
  if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE' || textDecoration.includes('line-through')) s = wrap(s, '~~')

  if (tag === 'P') {
    // Word writes lists as paragraphs that start with a typed bullet or number.
    if ((node.getAttribute('style') ?? '').includes('mso-list')) {
      const text = s.trim()
      const number = text.match(/^(\d+)[.)][\s\u00a0]*/)
      return `\n${number ? `${number[1]}. ` : '- '}${number ? text.slice(number[0].length) : text.replace(/^[·•o§Ø-][\s\u00a0]*/, '')}\n`
    }
    return `\n\n${s}\n\n`
  }
  if (BLOCKS.has(tag)) return `\n${s}\n`
  return s
}

function list(el: HTMLElement, depth: number): string {
  const ordered = el.tagName === 'OL'
  let n = Number(el.getAttribute('start') ?? 1)
  const out: string[] = []
  for (const child of Array.from(el.children) as HTMLElement[]) {
    // Some sources put a nested list beside the items instead of inside one.
    if (child.tagName === 'UL' || child.tagName === 'OL') {
      out.push(list(child, depth + 1))
      continue
    }
    let text = ''
    const nested: string[] = []
    for (const c of Array.from(child.childNodes)) {
      if (c instanceof HTMLElement && (c.tagName === 'UL' || c.tagName === 'OL')) nested.push(list(c, depth + 1))
      else text += convert(c, false)
    }
    text = text.replace(/\s*\n\s*/g, ' ').trim()
    if (text) out.push(`${'  '.repeat(depth)}${ordered ? `${n++}.` : '-'} ${text}`)
    out.push(...nested)
  }
  return out.join('\n')
}

function table(el: HTMLTableElement): string {
  const rows = Array.from(el.rows)
  const grid: string[][] = []
  rows.forEach((row, y) => {
    grid[y] ??= []
    let x = 0
    for (const cell of Array.from(row.cells)) {
      while (grid[y][x] !== undefined) x++
      const text = tidy(children(cell, false))
        .replace(/\n+/g, '<br>')
        .replace(/\u00a0/g, ' ')
        .replace(/\|/g, '\\|')
        .trim()
      // A merged cell keeps its text in the first place; the rest of its area stays empty.
      for (let dy = 0; dy < Math.max(1, cell.rowSpan) && y + dy < rows.length; dy++) {
        grid[y + dy] ??= []
        for (let dx = 0; dx < cell.colSpan; dx++) grid[y + dy][x + dx] = dy || dx ? '' : text
      }
      x += cell.colSpan
    }
  })
  const width = Math.max(0, ...grid.map((r) => r.length))
  // Tables used only for page layout (web pages, e-mails) are read as ordinary blocks.
  if (width < 2 || el.querySelector('table')) {
    return `\n\n${rows.map((r) => Array.from(r.cells, (c) => children(c, false)).join('\n')).join('\n')}\n\n`
  }
  return `\n\n${toTable(grid.filter((r) => r.some(Boolean)), width)}\n\n`
}

/** The first row is the header, as Markdown tables need one. */
function toTable(grid: string[][], width: number): string {
  if (grid.length === 0) return ''
  const row = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`
  return [row(grid[0]), row(Array(width).fill('---')), ...grid.slice(1).map(row)].join('\n')
}

function htmlToMarkdown(html: string): string | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  if (!doc.body.querySelector(STRUCTURE) && !html.includes('mso-list')) return null
  return tidy(children(doc.body, false)).replace(/\u00a0/g, ' ') || null
}

/** Tab separated lines (cells copied from a spreadsheet as plain text). */
function tsvToMarkdown(text: string): string | null {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n')
  const grid = lines.map((l) => l.split('\t').map((c) => c.trim().replace(/\|/g, '\\|')))
  const width = grid[0].length
  if (lines.length < 2 || width < 2) return null
  if (grid.some((r) => r.length !== width) || lines.every((l) => l.startsWith('\t'))) return null
  return toTable(grid, width)
}

/** onPaste of a Markdown text box. Inserts like typing, so ⌘Z undoes it; ⇧⌘V still pastes plain. */
export function pasteFormatted(e: ClipboardEvent<HTMLTextAreaElement>) {
  const data = e.clipboardData
  // Code editors colour their text with HTML; the plain text is the faithful one.
  if (data.types.includes('vscode-editor-data')) return
  const html = data.getData('text/html')
  const md = (html && htmlToMarkdown(html)) || tsvToMarkdown(data.getData('text/plain'))
  if (!md) return

  e.preventDefault()
  const el = e.currentTarget
  const before = el.value.slice(0, el.selectionStart)
  const after = el.value.slice(el.selectionEnd)
  let text = md
  // A block (table, list, heading…) starts on its own line and ends before the following text.
  if (/^(\||#{1,3} |[-*>] |\d+\. |```)/.test(md)) {
    if (before && !before.endsWith('\n\n')) text = (before.endsWith('\n') ? '\n' : '\n\n') + text
    if (!after.startsWith('\n')) text += '\n'
  }
  document.execCommand('insertText', false, text)
}
