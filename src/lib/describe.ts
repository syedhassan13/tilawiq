import type { QuranMeta } from "./engine/types";
import { juzOf, locate, pageOf, rukuOf } from "./engine/quran";

export const surahName = (m: QuranMeta, s: number) => m.suras[s - 1].tname;
export const surahArabic = (m: QuranMeta, s: number) => m.suras[s - 1].name;

/** "Al-Baqara 2:142 → 2:176" style label. */
export function rangeLabel(m: QuranMeta, from: number, to: number): string {
  if (from < 0) return "—";
  const a = locate(m, from);
  const b = locate(m, to);
  if (a.surah === b.surah) return `${surahName(m, a.surah)} ${a.surah}:${a.ayah}–${b.ayah}`;
  return `${surahName(m, a.surah)} ${a.surah}:${a.ayah} → ${surahName(m, b.surah)} ${b.surah}:${b.ayah}`;
}

export function paraRukuLabel(m: QuranMeta, from: number, to: number): string {
  if (from < 0) return "—";
  const j1 = juzOf(m, from);
  const j2 = juzOf(m, to);
  const r1 = paraRuku(m, from);
  const r2 = paraRuku(m, to);
  return j1 === j2 ? `Para ${j1}, ruku ${r1} → ${r2}` : `Para ${j1}, ruku ${r1} → Para ${j2}, ruku ${r2}`;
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
  return a === b ? `p. ${a}` : `pp. ${a}–${b}`;
};

export const fmtClock = (min: number) => {
  const mm = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(mm / 60);
  const m = mm % 60;
  const ap = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
};
export const fmtDur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`);
