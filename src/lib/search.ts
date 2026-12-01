/** Typing-to-find for lists: ignores case and accents (so "chep chinh ta" finds "Chép chính tả") and matches every word typed. */

/** Lower case, without accents; "đ" becomes "d". */
export const normalizeText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()

/** True when every word of `query` appears in at least one of `texts`. An empty query matches everything. */
export function matchesQuery(query: string, ...texts: readonly string[]): boolean {
  const words = normalizeText(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = texts.map(normalizeText).join(' ')
  return words.every((w) => haystack.includes(w))
}
