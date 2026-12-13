import { addDays, diffDays } from "./engine/calendar";
import type { ProgressLog, StoredPlan } from "./app-types";
import type { QuranMeta } from "./engine/types";
import { juzRange } from "./engine/quran";

/**
 * Current streak: consecutive days with any reading, counted back from today. Today not being read yet never breaks it,
 * and one missed day in any 7 is forgiven (a "grace day": it neither counts nor resets).
 */
export function currentStreak(logDates: Set<string>, todayISO: string, startDate: string): { streak: number; graceUsed: boolean; readToday: boolean } {
  let streak = 0;
  let graceUsed = false;
  let sinceGrace = 99;
  const span = diffDays(startDate, todayISO);
  for (let i = 0; i <= span + 1 && i < 400; i++) {
    const date = addDays(todayISO, -i);
    if (date < startDate) break;
    if (logDates.has(date)) {
      streak++;
      sinceGrace++;
    } else if (i === 0) {
      continue;
    } else if (sinceGrace >= 7) {
      sinceGrace = 0;
      graceUsed = true;
    } else break;
  }
  return { streak, graceUsed, readToday: logDates.has(todayISO) };
}

export function longestStreak(logDates: Set<string>, startDate: string, todayISO: string): number {
  let best = 0;
  let cur = 0;
  let sinceGrace = 99;
  for (let d = startDate; d <= todayISO; d = addDays(d, 1)) {
    if (logDates.has(d)) {
      cur++;
      sinceGrace++;
      best = Math.max(best, cur);
    } else if (sinceGrace >= 7 && cur > 0) sinceGrace = 0;
    else {
      cur = 0;
      sinceGrace = 99;
    }
  }
  return best;
}

export interface Achievement {
  code: string;
  title: string;
  desc: string;
  earned: boolean;
  /** 0..1 progress toward earning */
  progress: number;
}

export function juzCompletion(meta: QuranMeta, done: Uint8Array): number[] {
  return Array.from({ length: 30 }, (_, i) => {
    const [a, b] = juzRange(meta, i + 1);
    let c = 0;
    for (let x = a; x <= b; x++) c += done[x];
    return c / (b - a + 1);
  });
}

export function achievements(args: {
  meta: QuranMeta;
  done: Uint8Array;
  logs: ProgressLog[];
  plan: StoredPlan | null;
  todayNo: number;
  startDate: string;
  todayISO: string;
  fajrReads: number;
  cameBack: boolean;
}): Achievement[] {
  const { meta, done, logs, todayNo, startDate, todayISO } = args;
  const jc = juzCompletion(meta, done);
  const juzDone = jc.filter((x) => x >= 0.999).length;
  const dates = new Set(logs.map((l) => l.date));
  const st = currentStreak(dates, todayISO, startDate);
  const best = Math.max(st.streak, longestStreak(dates, startDate, todayISO));
  const last10 = logs.filter((l) => diffDays(startDate, l.date) + 1 >= 21).length;
  const mk = (code: string, title: string, desc: string, value: number, target: number): Achievement => ({ code, title, desc, earned: value >= target, progress: Math.min(1, value / target) });
  void todayNo;
  return [
    mk("first_juz", "First Juz", "Complete your first para.", juzDone, 1),
    mk("streak_3", "3-day streak", "Read three days in a row.", best, 3),
    mk("streak_7", "7-day streak", "A full week of reading.", best, 7),
    mk("streak_15", "Half-way heart", "15 days in a row (one grace day per week counts).", best, 15),
    mk("juz_10", "10 Juz", "Ten paras completed.", juzDone, 10),
    mk("juz_20", "20 Juz", "Twenty paras completed.", juzDone, 20),
    mk("fajr_reader", "Fajr Reader", "Read after Fajr on 5 different days.", args.fajrReads, 5),
    mk("comeback", "Comeback", "Fell behind, re-planned, and caught up.", args.cameBack ? 1 : 0, 1),
    mk("last10", "Last-10 Nights", "Read 5 times in the last ten days.", last10, 5),
    mk("khatm", "Khatm ✦", "Complete the whole Quran.", juzDone, 30),
  ];
}
