/**
 * Sizes of the acuity letters. logMAR is the logarithm of the smallest gap an eye resolves, in minutes of arc;
 * one stroke of the letter is that gap and the whole letter is five strokes high.
 * Levels the screen cannot draw faithfully are left out of the test. References: docs/VISION_TESTS.md.
 */
/** Bank and identity cards, ISO/IEC 7810 size ID-1, in millimetres. */
export const ID1_CARD = { long: 85.6, short: 53.98 };
/** CSS defines 96 px per inch; real screens differ, hence the calibration. */
export const NOMINAL_PX_PER_MM = 96 / 25.4;
const MINUTE_OF_ARC = Math.PI / (180 * 60);

export const strokeMm = (distanceM: number, logMar: number) => distanceM * 1000 * Math.tan(MINUTE_OF_ARC * 10 ** logMar);
export const optotypeMm = (distanceM: number, logMar: number) => 5 * strokeMm(distanceM, logMar);

export const ALL_LEVELS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0];

/** Keep levels with at least 2 device pixels per stroke that also fit in the available space. */
export function usableLevels(distanceM: number, ppm: number, dpr: number, maxPx: number): number[] {
  return ALL_LEVELS.filter((l) => {
    const px = optotypeMm(distanceM, l) * ppm;
    return px * dpr >= 10 && px <= maxPx;
  });
}

export interface AcuityState {
  levels: number[]; idx: number; phase: 'descend' | 'line' | 'done';
  shown: number; correct: number; passed: number[]; failed: number[];
}
export const LETTERS = 5, PASS = 4;

export const startAcuity = (levels: number[]): AcuityState =>
  ({ levels, idx: 0, phase: 'descend', shown: 0, correct: 0, passed: [], failed: [] });

/** One letter per size until the first miss, then full 5-letter lines around that point (4/5 passes). */
export function answer(s: AcuityState, ok: boolean): AcuityState {
  const last = s.levels.length - 1;
  if (s.phase === 'done') return s;
  if (s.phase === 'descend') {
    if (ok && s.idx < last) return { ...s, idx: s.idx + 1 };
    return { ...s, phase: 'line', idx: ok ? last : Math.max(0, s.idx - 2), shown: 0, correct: 0 };
  }
  const shown = s.shown + 1, correct = s.correct + (ok ? 1 : 0);
  if (correct >= PASS) {
    const passed = [...s.passed, s.idx];
    if (s.idx === last || s.failed.includes(s.idx + 1)) return { ...s, shown, correct, passed, phase: 'done' };
    return { ...s, passed, idx: s.idx + 1, shown: 0, correct: 0 };
  }
  if (shown - correct > LETTERS - PASS) {
    const failed = [...s.failed, s.idx];
    if (s.idx === 0 || s.passed.includes(s.idx - 1)) return { ...s, shown, correct, failed, phase: 'done' };
    return { ...s, failed, idx: s.idx - 1, shown: 0, correct: 0 };
  }
  return { ...s, shown, correct };
}

/** Smallest level passed, or null when even the largest was missed. */
export const bestLevel = (s: AcuityState): number | null =>
  s.passed.length ? s.levels[Math.max(...s.passed)] : null;
export const reachedLimit = (s: AcuityState) => s.passed.includes(s.levels.length - 1);

export const toDecimal = (logMar: number) => Math.round(10 ** -logMar * 100) / 100;
/** French notation, e.g. 8/10. */
export const toTenths = (logMar: number) => `${Math.round(10 ** -logMar * 100) / 10}/10`;

/** The letter in whole screen pixels: side within half a pixel of the exact size, three arms of equal thickness. */
export function wholePixelE(exact: number) {
  const side = Math.round(exact), arm = Math.round(exact / 5);
  return { side, arm, tops: [0, Math.round((side - arm) / 2), side - arm] };
}
