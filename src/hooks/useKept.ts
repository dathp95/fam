import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

/**
 * State of a screen that must survive leaving it. Home unmounts when the learner opens a lesson, its
 * vocabulary or a player, so plain `useState` there is lost on the way back (sort, filters, search...).
 * The values live in this module for the whole visit; a page reload starts fresh.
 */
const kept = new Map<string, unknown>()

export const keptValue = <T,>(key: string, initial: T): T => (kept.has(key) ? (kept.get(key) as T) : initial)
export const keepValue = (key: string, value: unknown): void => void kept.set(key, value)
/** Forget everything (tests). */
export const forgetKept = (): void => kept.clear()

/** Like `useState`, but a screen that is mounted again starts from the last value. */
export function useKept<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => keptValue(key, initial))
  useEffect(() => {
    keepValue(key, value)
  }, [key, value])
  return [value, setValue]
}
