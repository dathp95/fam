/** Special modes of the cinema mode: F plays without scoring, A and M also walk through a fixed series of views. */
export type SpecialMode = 'none' | 'F' | 'A' | 'M'

/** Which subtitle lines one step of A / M shows. */
export interface StepView {
  en: boolean
  vi: boolean
}

/** A: EN, EN + VN, VN, then no subtitles. M: the same, then shadow (with no subtitles). */
const VIEWS: readonly StepView[] = [
  { en: true, vi: false },
  { en: true, vi: true },
  { en: false, vi: true },
  { en: false, vi: false },
  { en: false, vi: false },
]

/** A and M go through steps; F and the normal mode do not. */
export const hasSteps = (mode: SpecialMode): boolean => mode === 'A' || mode === 'M'

/** Index of the last step: A ends with the no-subtitle step, M with the shadow step. */
export const lastStep = (mode: SpecialMode): number => (mode === 'M' ? 4 : mode === 'A' ? 3 : -1)

export const viewOfStep = (step: number): StepView => VIEWS[Math.min(Math.max(step, 0), VIEWS.length - 1)]

/** In M the last step is the shadow one. */
export const isShadowStep = (mode: SpecialMode, step: number): boolean => mode === 'M' && step === 4

/** Every special mode leaves the listen counter and the XP alone. */
export const countsListen = (mode: SpecialMode): boolean => mode === 'none'
