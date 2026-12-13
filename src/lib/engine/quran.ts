import type { QuranMeta, QuranWeights, Mode, Lang } from "./types";

/** Constants behind the time estimates (see DECISIONS.md #5). */
export const RECITE_MIN_PER_PAGE = 2.5; // "medium" reader at speed factor 1.0
export const WPM = { en: 150, ur: 160, tafsir: 280 } as const;

export interface QuranIndex {
  meta: QuranMeta;
  isPageStart: Uint8Array;
  isRukuStart: Uint8Array;
  isJuzStart: Uint8Array;
  totalLetters: number;
}

export function makeIndex(meta: QuranMeta, weights: QuranWeights): QuranIndex {
  const mk = (arr: number[]) => {
    const f = new Uint8Array(meta.total + 1);
    for (const i of arr) f[i] = 1;
    f[meta.total] = 1; // the end of the Quran is a boundary of everything
    return f;
  };
  return {
    meta,
    isPageStart: mk(meta.pageStart),
    isRukuStart: mk(meta.rukuStart),
    isJuzStart: mk(meta.juzStart),
    totalLetters: weights.letters.reduce((a, b) => a + b, 0),
  };
}

/** Greatest i with arr[i] <= x (arr ascending). */
function floorIdx(arr: number[], x: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export const juzOf = (m: QuranMeta, ayah: number) => floorIdx(m.juzStart, ayah) + 1;
export const pageOf = (m: QuranMeta, ayah: number) => floorIdx(m.pageStart, ayah) + 1;
export const rukuOf = (m: QuranMeta, ayah: number) => floorIdx(m.rukuStart, ayah) + 1;
export const surahOf = (m: QuranMeta, ayah: number) => floorIdx(m.suras.map((s) => s.start), ayah) + 1;

export function locate(m: QuranMeta, ayah: number): { surah: number; ayah: number } {
  let lo = 0;
  let hi = m.suras.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (m.suras[mid].start <= ayah) lo = mid;
    else hi = mid - 1;
  }
  return { surah: m.suras[lo].i, ayah: ayah - m.suras[lo].start + 1 };
}
export const ayahIndex = (m: QuranMeta, surah: number, ayah: number) => m.suras[surah - 1].start + ayah - 1;
export const ayahKey = (m: QuranMeta, idx: number) => {
  const l = locate(m, idx);
  return `${l.surah}:${l.ayah}`;
};
/** Inclusive ayah range of a juz (1..30), page (1..604) or ruku (1..556). */
export function juzRange(m: QuranMeta, j: number): [number, number] {
  return [m.juzStart[j - 1], (m.juzStart[j] ?? m.total) - 1];
}
export function pageRange(m: QuranMeta, p: number): [number, number] {
  return [m.pageStart[p - 1], (m.pageStart[p] ?? m.total) - 1];
}
export function rukuRange(m: QuranMeta, r: number): [number, number] {
  return [m.rukuStart[r - 1], (m.rukuStart[r] ?? m.total) - 1];
}

export type ModeFn = Mode | ((ayah: number) => Mode);

/**
 * Minutes needed to read each ayah (index = global ayah index) at reading-speed factor `speed`
 * (1.0 = medium reader; >1 slower). Recitation is proportional to Arabic letters, calibrated so the
 * average page takes RECITE_MIN_PER_PAGE. Translation / tafsir add words / wpm.
 */
export function atomMinutes(idx: QuranIndex, w: QuranWeights, mode: ModeFn, lang: Lang, speed = 1): number[] {
  const perLetter = (604 * RECITE_MIN_PER_PAGE) / idx.totalLetters;
  const out = new Array<number>(idx.meta.total);
  for (let i = 0; i < out.length; i++) {
    const m = typeof mode === "function" ? mode(i) : mode;
    let t = w.letters[i] * perLetter;
    if (m !== "recitation") t += (lang === "ur" ? w.ur[i] / WPM.ur : w.en[i] / WPM.en);
    if (m === "tafsir") t += w.tafsir[i] / WPM.tafsir;
    out[i] = t * speed;
  }
  return out;
}

export const sum = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
};

const pwCache = new WeakMap<QuranMeta, Float32Array>();
/** Per-ayah share of a Madani page (1 / ayahs on its page). Late paras have many short ayahs per page, so a flat average is wrong. */
export function pageWeights(m: QuranMeta): Float32Array {
  let w = pwCache.get(m);
  if (w) return w;
  w = new Float32Array(m.total);
  for (let p = 1; p <= m.pageStart.length; p++) {
    const [a, b] = pageRange(m, p);
    for (let i = a; i <= b; i++) w[i] = 1 / (b - a + 1);
  }
  pwCache.set(m, w);
  return w;
}
/** Fractional Madani pages covered by the inclusive ayah range. */
export function pagesIn(m: QuranMeta, from: number, to: number): number {
  const w = pageWeights(m);
  let s = 0;
  for (let i = from; i <= to; i++) s += w[i];
  return s;
}
/** Pages covered by the ayahs flagged in `done`. */
export function pagesDone(m: QuranMeta, done: Uint8Array): number {
  const w = pageWeights(m);
  let s = 0;
  for (let i = 0; i < m.total; i++) if (done[i]) s += w[i];
  return s;
}
