/** Special modes of the cinema mode: none of them scores; each walks through a fixed series of subtitle views. */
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

/** F: EN, EN + VN, VN. A: the same, then no subtitles. M: the same, then shadow (EN + VN), then plain playback with no subtitles. */
const VIEWS: Record<'F' | 'A' | 'M', readonly StepView[]> = {
  F: [EN, BOTH, VN],
  A: [EN, BOTH, VN, NONE],
  M: [EN, BOTH, VN, BOTH, NONE],
}

/** F, A and M go through steps; the normal mode does not. */
export const hasSteps = (mode: SpecialMode): boolean => mode !== 'none'

/** Index of the last step: VN in F, no subtitles in A, plain playback in M. */
export const lastStep = (mode: SpecialMode): number => (mode === 'M' ? 4 : mode === 'A' ? 3 : mode === 'F' ? 2 : -1)

export const viewOfStep = (mode: SpecialMode, step: number): StepView => {
  const list = VIEWS[mode === 'M' ? 'M' : mode === 'F' ? 'F' : 'A']
  return list[Math.min(Math.max(step, 0), list.length - 1)]
}

/** In M the fourth step (index 3) is the shadow one. */
export const isShadowStep = (mode: SpecialMode, step: number): boolean => mode === 'M' && step === 3

/** Every special mode leaves the listen counter and the XP alone. */
export const countsListen = (mode: SpecialMode): boolean => mode === 'none'

/** What one step is, for the caption shown before it starts. */
export type StepKind = 'en' | 'both' | 'vi' | 'shadow' | 'none'

export const stepKind = (mode: SpecialMode, step: number): StepKind => {
  if (isShadowStep(mode, step)) return 'shadow'
  const v = viewOfStep(mode, step)
  return v.en && v.vi ? 'both' : v.en ? 'en' : v.vi ? 'vi' : 'none'
}
