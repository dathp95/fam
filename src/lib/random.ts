/** Shuffling with an injectable source of randomness, so tests are deterministic. */

/** Source of randomness in [0, 1). */
export type Random = () => number

/** Random index in 0..length-1 (length must be ≥ 1). */
export function randomIndex(length: number, random: Random): number {
  return Math.min(length - 1, Math.floor(random() * length))
}

/** Random permutation of 0..n-1 (Fisher–Yates). */
export function shuffle(n: number, random: Random): number[] {
  const out = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = randomIndex(i + 1, random)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** True when `order` holds each of 0..n-1 exactly once. */
export function isPermutation(order: unknown, n: number): order is number[] {
  if (!Array.isArray(order) || order.length !== n) return false
  const seen = new Set<number>()
  for (const v of order as unknown[]) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= n || seen.has(v)) return false
    seen.add(v)
  }
  return true
}
