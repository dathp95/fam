/** Special modes of the cinema mode: F plays without scoring, A and M also walk through a fixed series of views. */
export type SpecialMode = 'none' | 'F' | 'A' | 'M'

/** Which subtitle lines one step of A / M shows. */
export interface StepView {
  en: boolean
  vi: boolean
}

const EN: StepView = { en: true, vi: false }
const BOTH: StepView = { en: true, vi: true }
const VN: StepView = { en: false, vi: true }
const NONE: StepView = { en: false, vi: false }

/** A: EN, EN + VN, VN, no subtitles. M: EN, EN + VN, VN, shadow (EN + VN), then plain playback with no subtitles. */
const VIEWS: Record<'A' | 'M', readonly StepView[]> = {
  A: [EN, BOTH, VN, NONE],
  M: [EN, BOTH, VN, BOTH, NONE],
}

/** F always shows both lines. */
export const FULL_VIEW: StepView = BOTH

/** A and M go through steps; F and the normal mode do not. */
export const hasSteps = (mode: SpecialMode): boolean => mode === 'A' || mode === 'M'

/** Index of the last step: the no-subtitle step in both A and M. */
export const lastStep = (mode: SpecialMode): number => (mode === 'M' ? 4 : mode === 'A' ? 3 : -1)

export const viewOfStep = (mode: SpecialMode, step: number): StepView => {
  const list = VIEWS[mode === 'M' ? 'M' : 'A']
  return list[Math.min(Math.max(step, 0), list.length - 1)]
}

/** In M the fourth step (index 3) is the shadow one. */
export const isShadowStep = (mode: SpecialMode, step: number): boolean => mode === 'M' && step === 3

/** Every special mode leaves the listen counter and the XP alone. */
export const countsListen = (mode: SpecialMode): boolean => mode === 'none'
