import { buildWindows, dayInputs, weekdayOf, type DayInput, type PlannedDay, type Prefs, type QuranMeta, type Routine, type TimeBlock } from "./engine";
import { blockIntervals } from "./engine";
import { BLOCK_META } from "./routines";
import { ramadanTimes, prayerMinutes, type CalcMethod, type City, type DayTimes, type MadhabId, type PrayerAdjust } from "./prayer";
import type { StoredPlan } from "./app-types";
import { pagesIn } from "./engine/quran";
import { fmtClock, fmtDur, rangeLabel, paraRukuLabel } from "./describe";
import { juzOf } from "./engine/quran";
import { resolveReadingPref, type ReadingPref } from "./engine";

/** Where the prayer times come from. Passed to every screen that needs them. */
export interface TimesCtx {
  city: City;
  method: CalcMethod;
  madhab: MadhabId;
  adjust?: PrayerAdjust;
  startDate: string;
}
export const timesOf = (c: TimesCtx): DayTimes[] => ramadanTimes(c.startDate, c.city, { method: c.method, madhab: c.madhab, adjust: c.adjust });
export const prayersOf = (c: TimesCtx) => (iso: string) => prayerMinutes(iso, c.city, { method: c.method, madhab: c.madhab, adjust: c.adjust });

export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type ItemKind = "block" | "prayer" | "meal" | "taraweeh" | "quran" | "free";
export interface TItem {
  kind: ItemKind;
  label: string;
  /** minutes since midnight */
  start: number;
  end: number;
  /** colour token (CSS value) */
  color: string;
  /** routine block this came from (so the UI can offer "edit") */
  blockId?: string;
  /** a Quran slot that falls in a time the person chose */
  chosen?: boolean;
  note?: string;
}
export interface TDay {
  weekday: number;
  /** the real Ramadan date this sheet was built from */
  date: string;
  dayNo: number;
  routineName?: string;
  items: TItem[];
  quranMin: number;
}

const prayerItem = (label: string, start: number, mins: number): TItem => ({ kind: "prayer", label, start, end: start + mins, color: "var(--gold)" });

/** Everything that happens in one day, in time order: routine, prayers, Sehri/Iftar, Taraweeh and the Quran slots. */
export function dayItems(day: DayInput, prefs: Prefs, sessions: { start: number; end: number; kind: string; readingMin: number }[] | null, routineName?: string): TItem[] {
  const p = day.prayers;
  const pb = prefs.prayerBuffer;
  const items: TItem[] = [];
  for (const b of day.blocks as TimeBlock[]) {
    const label = b.label?.trim() || BLOCK_META[b.type].label;
    for (const iv of blockIntervals(b)) items.push({ kind: b.type === "meal" ? "meal" : "block", label, start: iv.s, end: iv.e, color: BLOCK_META[b.type].color, blockId: b.id, note: routineName });
  }
  items.push({ kind: "meal", label: "Sehri", start: p.fajr - prefs.sehriLead, end: p.fajr, color: "var(--gold-wash)" });
  items.push(prayerItem("Fajr", p.fajr, pb));
  items.push(prayerItem(day.weekday === 5 ? "Jumu'ah" : "Dhuhr", p.dhuhr, day.weekday === 5 ? prefs.jumuahMinutes : pb));
  items.push(prayerItem("Asr", p.asr, pb));
  items.push({ kind: "meal", label: "Iftar", start: p.maghrib, end: p.maghrib + prefs.iftarBuffer, color: "var(--vermillion)" });
  items.push(prayerItem("Isha", p.isha, pb));
  if (prefs.taraweeh) items.push({ kind: "taraweeh", label: "Taraweeh", start: p.isha + prefs.taraweehOffset, end: p.isha + prefs.taraweehOffset + prefs.taraweehDuration, color: "var(--lapis)" });

  const prefIvs = (prefs.readingPrefs ?? []).map((r: ReadingPref) => resolveReadingPref(day, prefs, r));
  const inPref = (s: number, e: number) => prefIvs.some((iv) => s < iv.e && e > iv.s);
  const taken: { s: number; e: number }[] = [];
  for (const s of sessions ?? []) {
    items.push({ kind: "quran", label: "Quran reading", start: s.start, end: s.end, color: "var(--lapis)", chosen: s.kind === "preferred" || inPref(s.start, s.end), note: `${Math.round(s.readingMin)} min of reading` });
    taken.push({ s: s.start, e: s.end });
  }
  // free gaps that are still left: offered as extra time to read
  for (const w of buildWindows(day, prefs)) {
    if (w.end - w.start < Math.max(20, prefs.minSession)) continue;
    if (taken.some((t) => w.start < t.e && w.end > t.s)) continue;
    items.push({ kind: "free", label: "Free: extra Quran time", start: w.start, end: w.end, color: "var(--track)", chosen: w.kind === "preferred" });
  }
  return items.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start || a.end - b.end);
}

/** A typical week, Monday to Sunday. For each weekday we use the first real Ramadan day that falls on it. */
export function weekTimetable(args: { routines: Routine[]; dateAssignments?: Record<string, string>; prefs: Prefs; plan: StoredPlan | null; times: TimesCtx }): TDay[] {
  const { routines, prefs, plan, times } = args;
  const inputs = dayInputs({ startDate: times.startDate, prayersFor: prayersOf(times), routines, dateAssignments: args.dateAssignments });
  const out: TDay[] = [];
  for (const wd of WEEK_ORDER) {
    const day = inputs.find((d) => weekdayOf(d.date) === wd && !(plan?.days.find((p) => p.dayNo === d.dayNo)?.isBuffer)) ?? inputs.find((d) => weekdayOf(d.date) === wd)!;
    const pd = plan?.days.find((p) => p.dayNo === day.dayNo);
    const sessions = pd?.sessions.filter((s) => s.from >= 0) ?? null;
    const routine = routines.find((r) => r.days.includes(wd));
    const items = dayItems(day, prefs, sessions, routine?.name);
    out.push({ weekday: wd, date: day.date, dayNo: day.dayNo, routineName: routine?.name, items, quranMin: (sessions ?? []).reduce((a, s) => a + s.readingMin, 0) });
  }
  return out;
}

export const timeRange = (a: number, b: number) => `${fmtClock(a)} – ${fmtClock(b)}`;

/** One row per planned day for the printable plan. */
export function planRows(plan: StoredPlan, meta: QuranMeta) {
  return plan.days.map((d: PlannedDay) => ({
    dayNo: d.dayNo,
    date: d.date,
    buffer: d.isBuffer && d.ayahCount === 0,
    reading: d.ayahCount ? rangeLabel(meta, d.from, d.to) : "Rest / buffer day",
    para: d.ayahCount ? (juzOf(meta, d.from) === juzOf(meta, d.to) ? `Para ${juzOf(meta, d.from)}` : `Para ${juzOf(meta, d.from)}–${juzOf(meta, d.to)}`) : "",
    pages: d.ayahCount ? pagesIn(meta, d.from, d.to).toFixed(1) : "",
    minutes: d.ayahCount ? fmtDur(d.minutes) : "",
    times: d.sessions.map((s) => timeRange(s.start, s.end)).join("\n"),
    paraRuku: d.ayahCount ? paraRukuLabel(meta, d.from, d.to) : "",
  }));
}
