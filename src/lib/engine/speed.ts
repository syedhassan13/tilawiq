/** Reading-speed adaptation (EWMA): s <- 0.7 s + 0.3 (actual / estimated), clamped to [0.5, 2]. */
export function updateSpeed(current: number, estimatedMin: number, actualMin: number): number {
  if (!(estimatedMin > 0) || !(actualMin > 0)) return current;
  const next = 0.7 * current + 0.3 * (current * (actualMin / estimatedMin));
  return Math.min(2, Math.max(0.5, next));
}

/** Calibration: the user read one page in `seconds`. Returns the speed factor (1.0 = 2.5 min/page "medium"). */
export function speedFromPageSeconds(seconds: number, recitePerPageMin = 2.5): number {
  return Math.min(2, Math.max(0.5, seconds / 60 / recitePerPageMin));
}

export const SPEED_PRESETS = { fast: 0.72, medium: 1, slow: 1.4 } as const;
