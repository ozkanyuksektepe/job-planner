import type { ReactNode } from 'react'

// A small Markdown subset rendered straight to React elements (never to HTML strings, so
// nothing typed can inject markup). Blocks: # headings, - / * / 1. lists, - [ ] checklists,
// > quotes, ``` code, --- rules, paragraphs (single line breaks kept). Inline: **bold**,
// *italic* / _italic_, ~~strike~~, `code`, [text](url) and bare http(s) links.

export type MarkdownOptions = {
  /** Called with the source line index of a checklist item that was clicked. */
  onToggle?: (line: number) => void
  /** Draw links as plain text (inside something that is itself a link). */
  plainLinks?: boolean
}

const CHECK_RE = /^(\s*[-*]\s+)\[( |x|X)\](\s+|$)/
const BULLET_RE = /^\s*[-*+]\s+/
const ORDERED_RE = /^\s*(\d+)[.)]\s+/

/** Flips the checklist box on a line of the source. */
export function toggleChecklistLine(src: string, line: number): string {
  const lines = src.split('\n')
  const m = lines[line]?.match(CHECK_RE)
  if (!m) return src
  const done = m[2] !== ' '
  lines[line] = lines[line].replace(CHECK_RE, `${m[1]}[${done ? ' ' : 'x'}]${m[3]}`)
  return lines.join('\n')
}

/** The text without Markdown marks, for one-line previews. */
export function plainText(src: string): string {
  return src
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*#{1,6}\s+/, '')
        .replace(CHECK_RE, (_m, _a, x) => (x === ' ' ? '☐ ' : '☑ '))
        .replace(BULLET_RE, '• ')
        .replace(/^\s*>\s?/, '')
        .replace(/^```.*$/, ''),
    )
    .join(' ')
    .replace(/\[([^\]]+)\]\((?:[^)\s]+)\)/g, '$1')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|\W)[*_](\S[^*_]*?)[*_](?=\W|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Checklist progress of a text, e.g. for "2/5" badges. */
export function checklistCount(src: string): { done: number; total: number } {
  let done = 0
  let total = 0
  for (const l of src.split('\n')) {
    const m = l.match(CHECK_RE)
    if (m) {
      total++
      if (m[2] !== ' ') done++
    }
  }
  return { done, total }
}

const SAFE_URL = /^(https?:\/\/|mailto:)/i

function inline(text: string, opts: MarkdownOptions, key = 'i'): ReactNode[] {
  const out: ReactNode[] = []
  // One pass over the text; the earliest match of any inline form wins.
  const re =
    /(`[^`]+`)|(\*\*[^*]+?\*\*|__[^_]+?__)|(~~[^~]+?~~)|(\[[^\]]+\]\([^)\s]+\))|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|((?:^|(?<=[\s(]))[*_][^*_\s][^*_]*?[*_](?=[\s).,;:!?]|$))/g
  let last = 0
  let n = 0
  for (const m of text.matchAll(re)) {
    const at = m.index!
    if (at > last) out.push(text.slice(last, at))
    const k = `${key}-${n++}`
    const [all, code, bold, strike, link, url, em] = m
    if (code) out.push(<code key={k} className="md-code">{code.slice(1, -1)}</code>)
    else if (bold) out.push(<strong key={k} className="font-semibold">{inline(bold.slice(2, -2), opts, k)}</strong>)
    else if (strike) out.push(<s key={k} className="text-zinc-400">{inline(strike.slice(2, -2), opts, k)}</s>)
    else if (link || url) {
      const [label, href] = link ? [link.slice(1, link.indexOf('](')), link.slice(link.indexOf('](') + 2, -1)] : [url, url]
      out.push(
        SAFE_URL.test(href) && !opts.plainLinks ? (
          <a
            key={k}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-600 underline decoration-accent-300 underline-offset-2 hover:decoration-accent-600"
            onClick={(e) => e.stopPropagation()}
          >
            {link ? inline(label, opts, k) : label}
          </a>
        ) : (
          <span key={k} className="underline decoration-zinc-300 underline-offset-2">
            {link ? inline(label, opts, k) : label}
          </span>
        ),
      )
    } else if (em) out.push(<em key={k}>{inline(em.slice(1, -1), opts, k)}</em>)
    else out.push(all)
    last = at + all.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

type ListItem = { line: number; text: string; check?: boolean }

/** Renders Markdown source as React elements. */
export function renderMarkdown(src: string, opts: MarkdownOptions = {}): ReactNode[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: ReactNode[] = []
  let i = 0
  let para: string[] = []

  const flushPara = () => {
    if (para.length === 0) return
    const k = `p${i}-${out.length}`
    out.push(
      <p key={k}>
        {para.flatMap((l, j) => (j === 0 ? inline(l, opts, `${k}-${j}`) : [<br key={`${k}-br${j}`} />, ...inline(l, opts, `${k}-${j}`)]))}
      </p>,
    )
    para = []
  }

  while (i < lines.length) {
    const line = lines[i]

    if (/^\s*```/.test(line)) {
      flushPara()
      const body: string[] = []
      i++
      while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++])
      i++
      out.push(
        <pre key={`pre${i}`} className="md-pre">
          <code>{body.join('\n')}</code>
        </pre>,
      )
      continue
    }

    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      flushPara()
      const k = `h${i}`
      const cls = ['md-h1', 'md-h2', 'md-h3'][h[1].length - 1]
      out.push(
        h[1].length === 1 ? (
          <h3 key={k} className={cls}>{inline(h[2], opts, k)}</h3>
        ) : h[1].length === 2 ? (
          <h4 key={k} className={cls}>{inline(h[2], opts, k)}</h4>
        ) : (
          <h5 key={k} className={cls}>{inline(h[2], opts, k)}</h5>
        ),
      )
      i++
      continue
    }

    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      flushPara()
      out.push(<hr key={`hr${i}`} className="md-hr" />)
      i++
      continue
    }

    if (/^\s*>/.test(line)) {
      flushPara()
      const body: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''))
      out.push(
        <blockquote key={`q${i}`} className="md-quote">
          {renderMarkdown(body.join('\n'), { ...opts, onToggle: undefined })}
        </blockquote>,
      )
      continue
    }

    const ordered = ORDERED_RE.test(line)
    if (BULLET_RE.test(line) || ordered) {
      flushPara()
      const items: ListItem[] = []
      const start = ordered ? Number(line.match(ORDERED_RE)![1]) : 1
      while (i < lines.length && (ordered ? ORDERED_RE.test(lines[i]) : BULLET_RE.test(lines[i]))) {
        const l = lines[i]
        const c = l.match(CHECK_RE)
        if (c) items.push({ line: i, text: l.slice(c[0].length), check: c[2] !== ' ' })
        else items.push({ line: i, text: l.replace(ordered ? ORDERED_RE : BULLET_RE, '') })
        i++
      }
      const isChecklist = items.every((it) => it.check !== undefined)
      const body = items.map((it) => {
        const k = `li${it.line}`
        if (it.check === undefined) return <li key={k}>{inline(it.text, opts, k)}</li>
        return (
          <li key={k} className="md-check">
            <input
              type="checkbox"
              checked={it.check}
              disabled={!opts.onToggle}
              onChange={() => opts.onToggle?.(it.line)}
              onClick={(e) => e.stopPropagation()}
              aria-label={it.text}
            />
            <span className={it.check ? 'text-zinc-400 line-through' : undefined}>{inline(it.text, opts, k)}</span>
          </li>
        )
      })
      out.push(
        ordered ? (
          <ol key={`ol${i}`} start={start} className="md-ol">{body}</ol>
        ) : (
          <ul key={`ul${i}`} className={isChecklist ? 'md-checklist' : 'md-ul'}>{body}</ul>
        ),
      )
      continue
    }

    if (line.trim() === '') flushPara()
    else para.push(line)
    i++
  }
  flushPara()
  return out
}
