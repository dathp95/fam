/**
 * Typing-to-find for lists: ignores case and accents (so "chep chinh ta" finds "Chép chính tả") and looks for
 * what was typed as one phrase, in order ("part 1" finds "Part 1: …", not "Test 1 - Part 2"). Matching each
 * word on its own would let the "1" match any other "1" in the title.

/** Lower case, without accents; "đ" becomes "d". */
export const normalizeText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()

/** Normalized, with every run of spaces and punctuation (" - ", ":", "'") turned into one space. */
export const squash = (text: string): string => normalizeText(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** True when the typed phrase appears, as it is, in at least one of `texts`. An empty query matches everything. */
export function matchesQuery(query: string, ...texts: readonly string[]): boolean {
  const phrase = squash(query)
  if (phrase === '') return true
  return texts.some((t) => squash(t).includes(phrase))
}
