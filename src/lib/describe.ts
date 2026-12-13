import type { QuranMeta } from "./engine/types";
import { juzOf, locate, pageOf } from "./engine/quran";

export const surahName = (m: QuranMeta, s: number) => m.suras[s - 1].tname;
export const surahArabic = (m: QuranMeta, s: number) => m.suras[s - 1].name;

/**
 * Plain-words label for a stretch of the Quran, used everywhere in the app:
 *   "Surah Al-Fatiha" · "Al-Baqarah, verses 146–252" · "Al-Fatiha to Al-Baqarah, verse 145" ·
 *   "Al-Baqarah from verse 253 to Al-Imran, verse 92"
 * (a verse number is left out when the range starts at a surah's first verse or ends at its last).
 */
export function rangeLabel(m: QuranMeta, from: number, to: number): string {
  if (from < 0) return "—";
  const a = locate(m, from);
  const b = locate(m, to);
  const sa = surahName(m, a.surah);
  const sb = surahName(m, b.surah);
  const startsAtTop = a.ayah === 1;
  const endsAtEnd = b.ayah === m.suras[b.surah - 1].ayas;
  if (a.surah === b.surah) {
    if (startsAtTop && endsAtEnd) return `Surah ${sa}`;
    if (a.ayah === b.ayah) return `${sa}, verse ${a.ayah}`;
    return `${sa}, verses ${a.ayah}–${b.ayah}`;
  }
  const left = startsAtTop ? sa : `${sa} from verse ${a.ayah}`;
  const right = endsAtEnd ? sb : `${sb}, verse ${b.ayah}`;
  return `${left} to ${right}`;
}

export function paraRukuLabel(m: QuranMeta, from: number, to: number): string {
  if (from < 0) return "—";
  const j1 = juzOf(m, from);
  const j2 = juzOf(m, to);
  const r1 = paraRuku(m, from);
  const r2 = paraRuku(m, to);
  if (j1 === j2) return r1 === r2 ? `Para ${j1}, ruku ${r1}` : `Para ${j1}, ruku ${r1} to ${r2}`;
  return `Para ${j1}, ruku ${r1} to Para ${j2}, ruku ${r2}`;
}

/**
 * Ruku number counted within its para, as printed in South-Asian Mushafs: the part of a ruku before the
 * first ع mark in a para is ruku 1, and every ruku end after that starts the next number.
 */
export function paraRuku(m: QuranMeta, ayah: number): number {
  const jStart = m.juzStart[juzOf(m, ayah) - 1];
  let n = 1;
  for (const s of m.rukuStart) if (s > jStart && s <= ayah) n++;
  return n;
}

/** Number of rukus in a para (counting the partial one at its start). */
export function rukusInPara(m: QuranMeta, juz: number): number {
  const a = m.juzStart[juz - 1];
  const b = m.juzStart[juz] ?? m.total;
  return 1 + m.rukuStart.filter((s) => s > a && s < b).length;
}

/** Global ayah range [from,to] of ruku `r` (1-based) inside para `juz`. */
export function paraRukuRange(m: QuranMeta, juz: number, r: number): [number, number] {
  const a = m.juzStart[juz - 1];
  const b = (m.juzStart[juz] ?? m.total) - 1;
  const starts = [a, ...m.rukuStart.filter((s) => s > a && s <= b)];
  const from = starts[Math.min(r, starts.length) - 1];
  const to = (starts[Math.min(r, starts.length)] ?? b + 1) - 1;
  return [from, Math.min(to, b)];
}

export const pageLabel = (m: QuranMeta, from: number, to: number) => {
  const a = pageOf(m, from);
  const b = pageOf(m, to);
  return a === b ? `Page ${a}` : `Pages ${a}–${b}`;
};

export const fmtClock = (min: number) => {
  const mm = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(mm / 60);
  const m = mm % 60;
  const ap = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
};
export const fmtDur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`);
