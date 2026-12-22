/** Frontend twin of store.NormalizeTag: the tag a typed word stands for, "" when it cannot be one. */
export function normalizeTag(s: string): string {
  const t = s.trim().replace(/^[@#]+/, '').toLocaleLowerCase('tr-TR').split(/\s+/).filter(Boolean).join('-')
  return [...t].length <= 32 && /^[\p{L}\p{N}\-_.]+$/u.test(t) ? t : ''
}

/** Where a tag's tasks are listed. */
export const tagHref = (tag: string) => `/etiketler/${encodeURIComponent(tag)}`
