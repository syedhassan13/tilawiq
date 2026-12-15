import { pageWeights } from "./engine/quran";
import { DEFAULT_PREFS, RAMADAN_DAYS, atomMinutes, capacities, dayInputs, diffDays, makeIndex, plan, replan, type DayCapacity, type PlanResult, type PlannedDay, type QuranIndex, type QuranMeta, type QuranWeights, type ReplanResult, type CatchUpOption } from "./engine";
import { cityOf, prayerMinutes } from "./prayer";
import type { DataSnapshot, Profile, ProgressLog, Settings, StoredPlan } from "./app-types";

export interface Core {
  meta: QuranMeta;
  weights: QuranWeights;
  index: QuranIndex;
}
export const makeCore = (meta: QuranMeta, weights: QuranWeights): Core => ({ meta, weights, index: makeIndex(meta, weights) });

export interface PlanContext extends DataSnapshot {
  core: Core;
  profile: Pick<Profile, "cityId" | "city" | "method" | "madhab" | "adjust" | "transLang">;
  settings: Settings;
}

export const prayersFn = (p: PlanContext["profile"]) => (iso: string) => prayerMinutes(iso, cityOf(p), { method: p.method, madhab: p.madhab, adjust: p.adjust });

/** Capacity for each day from `fromDay` to 30 (buffer days are the last `bufferDays`). */
export function daysFrom(ctx: PlanContext, fromDay: number): DayCapacity[] {
  const inputs = dayInputs({
    startDate: ctx.settings.startDate,
    days: RAMADAN_DAYS,
    fromDay,
    prayersFor: prayersFn(ctx.profile),
    routines: ctx.routines,
    dateAssignments: ctx.dateAssignments,
    overrides: ctx.overrides,
  });
  return capacities(inputs, ctx.settings.prefs ?? DEFAULT_PREFS, ctx.settings.bufferDays);
}

/** Union of all logged ranges as a per-ayah flag array. */
export function completedSet(logs: ProgressLog[], total: number): Uint8Array {
  const done = new Uint8Array(total);
  for (const l of logs) for (let a = Math.max(0, l.from); a <= Math.min(total - 1, l.to); a++) done[a] = 1;
  return done;
}
export const remainingAtoms = (done: Uint8Array): number[] => {
  const out: number[] = [];
  for (let i = 0; i < done.length; i++) if (!done[i]) out.push(i);
  return out;
};
export const countDone = (done: Uint8Array, from: number, to: number) => {
  let c = 0;
  for (let a = from; a <= to; a++) c += done[a];
  return c;
};

/** Today's day number (1..30). 0 or negative before Ramadan; >30 after. */
export const dayNoFor = (startDate: string, todayISO: string) => diffDays(startDate, todayISO) + 1;

export function toStored(r: PlanResult, ctx: PlanContext, past: PlannedDay[], prev: StoredPlan | null, reason: string): StoredPlan {
  const days = [...past, ...r.days].sort((a, b) => a.dayNo - b.dayNo);
  const version = (prev?.version ?? 0) + 1;
  return {
    version,
    createdAt: new Date().toISOString(),
    mode: ctx.settings.mode,
    granularity: ctx.settings.granularity,
    speed: ctx.settings.speed,
    days,
    load: r.load,
    status: r.status,
    usedBufferDays: r.usedBufferDays,
    finishDay: r.finishDay,
    requiredMin: r.requiredMin,
    capacityMin: r.capacityMin,
    explanation: r.explanation,
    history: [...(prev?.history ?? []), { version, at: new Date().toISOString(), reason }],
  };
}

/** Build (or rebuild from `fromDay`) the plan. Days before `fromDay` are kept untouched from `prev`. */
export function buildPlan(ctx: PlanContext, done: Uint8Array, fromDay: number, prev: StoredPlan | null, reason: string): StoredPlan {
  const { core, settings, profile } = ctx;
  const from = Math.max(1, Math.min(fromDay, RAMADAN_DAYS));
  const atoms = remainingAtoms(done);
  const minutes = atomMinutes(core.index, core.weights, settings.mode, profile.transLang, settings.speed);
  const days = daysFrom(ctx, from);
  const r = plan({ index: core.index, atoms, minutes, days, granularity: settings.granularity, prefs: settings.prefs }, {});
  const past = prev ? prev.days.filter((d) => d.dayNo < from) : [];
  return toStored(r, ctx, past, prev, reason);
}

export function computeReplan(ctx: PlanContext, done: Uint8Array, current: StoredPlan, fromDay: number): ReplanResult {
  const { core, settings, profile } = ctx;
  const from = Math.max(1, Math.min(fromDay, RAMADAN_DAYS));
  return replan({
    index: core.index,
    weights: core.weights,
    atoms: remainingAtoms(done),
    mode: settings.mode,
    lang: profile.transLang,
    speed: settings.speed,
    days: daysFrom(ctx, from),
    originalTargets: current.days.filter((d) => d.dayNo >= from).map((d) => d.targetMin),
    granularity: settings.granularity,
    prefs: settings.prefs,
  });
}

export function applyOption(ctx: PlanContext, current: StoredPlan, option: CatchUpOption, fromDay: number): StoredPlan {
  const past = current.days.filter((d) => d.dayNo < fromDay);
  return toStored(option.plan, ctx, past, current, `Catch-up: ${option.title}`);
}

export type DayStatus = "done" | "partial" | "missed" | "pending" | "rest";
export function dayStatus(day: PlannedDay, done: Uint8Array, todayNo: number): { status: DayStatus; done: number; total: number; frac: number } {
  if (day.ayahCount === 0 || day.from < 0) return { status: "rest", done: 0, total: 0, frac: 1 };
  const total = day.to - day.from + 1;
  const d = countDone(done, day.from, day.to);
  const frac = d / total;
  let status: DayStatus;
  if (frac >= 0.999) status = "done";
  else if (day.dayNo < todayNo) status = d > 0 ? "partial" : "missed";
  else status = d > 0 ? "partial" : "pending";
  return { status, done: d, total, frac };
}

// Retain missed days for history, but count an Ayah only at its latest assignment.
function outstanding(plan: StoredPlan, done: Uint8Array, todayNo: number) {
  const seen = done.slice();
  const missed: number[] = [];
  for (let k = plan.days.length - 1; k >= 0; k--) {
    const d = plan.days[k];
    if (!d.ayahCount || d.from < 0) continue;
    for (let i = d.from; i <= d.to; i++) {
      if (!seen[i] && d.dayNo < todayNo) missed.push(i);
      seen[i] = 1;
    }
  }
  return missed;
}

/** Ayahs planned for days before today that are not completed. */
export function behindAyahs(plan: StoredPlan, done: Uint8Array, todayNo: number): number {
  return outstanding(plan, done, todayNo).length;
}

export const AYAHS_PER_PAGE = 6236 / 604;
export const pagesOf = (ayahs: number) => ayahs / AYAHS_PER_PAGE;

/** Exact pages still unread from days before today. */
export function behindPagesExact(meta: QuranMeta, plan: StoredPlan, done: Uint8Array, todayNo: number): number {
  const w = pageWeights(meta);
  return outstanding(plan, done, todayNo).reduce((sum, i) => sum + w[i], 0);
}
