import type { DayCapacity, Granularity, Lang, Mode, PlanResult, Prefs, QuranWeights } from "./types";
import { COMFORTABLE, allocate, finalizePlan, fmtHours, plan, planFromTargets, prefix, type PlanInput } from "./planner";
import { atomMinutes, juzOf, juzRange, pageWeights, type QuranIndex } from "./quran";

function pagesOfAtoms(index: QuranIndex, atoms: ArrayLike<number>): number {
  const w = pageWeights(index.meta);
  let s = 0;
  for (let i = 0; i < atoms.length; i++) s += w[atoms[i]];
  return s;
}

export const MAX_DAILY_INCREASE = 0.25;

export type OptionId = "spread" | "weekend_sprint" | "use_buffer" | "lighter_mode";

export interface CatchUpOption {
  id: OptionId;
  title: string;
  /** Template wording (the LLM may rephrase it, never the numbers). */
  summary: string;
  plan: PlanResult;
  finishDay: number;
  /** Largest per-day increase vs the plan being replaced, as a fraction (0.2 = +20 %). */
  maxIncrease: number;
  /** True when the option goes beyond the +25 % daily cap: the user has to opt in. */
  needsAcceptance: boolean;
  facts: Record<string, string | number>;
}

export interface ReplanInput {
  index: QuranIndex;
  weights: QuranWeights;
  /** Remaining (not yet completed) ayahs, ordered. */
  atoms: number[];
  mode: Mode;
  lang: Lang;
  speed: number;
  /** Remaining days, buffer days last. */
  days: DayCapacity[];
  /** Minutes the plan being replaced had for each of those days. */
  originalTargets: number[];
  granularity: Granularity;
  prefs: Prefs;
  maxIncrease?: number;
}

export interface ReplanResult {
  remainingMin: number;
  /** Minutes the old plan expected for the remaining days minus what is now actually needed (>0 = behind). */
  behindMin: number;
  behindPages: number;
  options: CatchUpOption[];
  recommended: OptionId | null;
}

const LIGHTER: Record<Mode, Mode | null> = { tafsir: "tarjuma", tarjuma: "recitation", recitation: null };
const MODE_NAME: Record<Mode, string> = { recitation: "recitation only", tarjuma: "recitation with Tarjuma", tafsir: "Tarjuma + Tafseer" };
export const modeName = (m: Mode) => MODE_NAME[m];

function maxIncreaseOf(p: PlanResult, orig: number[]): number {
  let m = 0;
  p.days.forEach((d, i) => {
    if (orig[i] > 1 && d.minutes > 0) m = Math.max(m, d.minutes / orig[i] - 1);
  });
  return m;
}

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const wd = (iso: string) => WEEKDAY[new Date(iso + "T00:00:00Z").getUTCDay()];

/** Smallest "keep the heavier mode from juz J" split whose spread load is comfortable. */
export function hybridSplit(input: ReplanInput, heavy: Mode, light: Mode): { fromAyah: number; juz: number; minutes: number[] } | null {
  const { index, weights, atoms, lang, speed, days } = input;
  const capPlan = days.reduce((s, d) => s + (d.isBuffer ? 0 : d.capacity), 0);
  if (atoms.length === 0 || capPlan <= 0) return null;
  const candidates: number[] = [];
  for (let j = 1; j <= 31; j++) candidates.push(j <= 30 ? index.meta.juzStart[j - 1] : index.meta.total);
  for (const start of candidates) {
    const mins = atomMinutes(index, weights, (a) => (a >= start ? heavy : light), lang, speed);
    const req = atoms.reduce((s, a) => s + mins[a], 0);
    if (req / capPlan <= COMFORTABLE) {
      return { fromAyah: start, juz: start >= index.meta.total ? 31 : juzOf(index.meta, start), minutes: mins };
    }
  }
  return null;
}

export function replan(input: ReplanInput): ReplanResult {
  const { index, weights, atoms, mode, lang, speed, days, originalTargets, granularity, prefs } = input;
  const maxInc = input.maxIncrease ?? MAX_DAILY_INCREASE;
  const minutes = atomMinutes(index, weights, mode, lang, speed);
  const base: PlanInput = { index, atoms, minutes, days, granularity, prefs };
  const required = prefix(atoms, minutes)[atoms.length];
  const origSum = originalTargets.reduce((a, b) => a + b, 0);
  const behindMin = Math.max(0, required - origSum);
  const behindPages = behindMin / Math.max(required, 1) * pagesOfAtoms(index, atoms);
  const hasBuffer = days.some((d) => d.isBuffer);
  const options: CatchUpOption[] = [];
  const add = (id: OptionId, title: string, summary: string, p: PlanResult, facts: CatchUpOption["facts"]) => {
    const mi = maxIncreaseOf(p, originalTargets);
    options.push({ id, title, summary, plan: p, finishDay: p.finishDay, maxIncrease: mi, needsAcceptance: mi > maxInc + 0.005 || p.status === "infeasible", facts });
  };
  const nDays = (p: PlanResult) => p.days.filter((d) => d.ayahCount > 0).length;
  // +25 % applies to days that already had a target; reserved buffer days have no baseline, so only capacity limits them
  const hi = originalTargets.map((o, i) => (days[i].isBuffer ? Infinity : o * (1 + maxInc)));
  const extraMinPerDay = (p: PlanResult) => Math.max(0, (p.days.reduce((s, d) => s + d.minutes, 0) - origSum) / Math.max(nDays(p), 1));

  // 1. Spread over the remaining planning days, respecting +25 % / day when it fits.
  const spread = plan(base, { hiLimit: hi });
  const reflow = behindMin <= 0.5;
  add(
    "spread",
    reflow ? "Re-flow my plan" : "Spread it out",
    reflow
      ? `Move the remaining reading around your new schedule and still finish on day ${spread.finishDay}.`
      : `Read about ${Math.round(extraMinPerDay(spread))} extra minutes (≈ ${Math.max(1, Math.round((behindPages / Math.max(nDays(spread), 1)) * 10) / 10)} pages) a day for the next ${nDays(spread)} days and finish on day ${spread.finishDay}.`,
    spread,
    { extraMinPerDay: Math.round(extraMinPerDay(spread)), days: nDays(spread), finishDay: spread.finishDay },
  );

  // 2. Use the buffer days (only distinct if spread did not already need them).
  if (hasBuffer && !spread.usedBufferDays && behindMin > 0.5) {
    const buf = plan(base, { includeBuffer: true, hiLimit: hi });
    if (buf.finishDay > spread.finishDay) {
      add("use_buffer", "Use your buffer days", `Keep a lighter daily load and finish on day ${buf.finishDay} instead of day ${spread.finishDay}.`, buf, {
        finishDay: buf.finishDay,
        normallyFinishDay: spread.finishDay,
      });
    }
  }

  // 3. Weekend / free-day sprint: baseline stays, the deficit lands on the days with the most spare time.
  if (behindMin > 0.5) {
    const planningIdx = days.map((d, i) => i).filter((i) => !days[i].isBuffer);
    const spare = days.map((d, i) => (days[i].isBuffer ? 0 : Math.max(0, d.capacity - originalTargets[i])));
    const ranked = [...planningIdx].filter((i) => spare[i] > 5).sort((a, b) => spare[b] - spare[a]);
    const k = Math.max(1, Math.ceil(planningIdx.length * 0.25));
    const sprint = ranked.slice(0, k);
    let rest = behindMin;
    const extra = new Array(days.length).fill(0);
    const give = (idxs: number[]) => {
      const room = idxs.reduce((s, i) => s + (spare[i] - extra[i]), 0);
      if (room <= 0) return;
      const take = Math.min(rest, room);
      for (const i of idxs) extra[i] += (take * (spare[i] - extra[i])) / room;
      rest -= take;
    };
    give(sprint);
    if (rest > 0.5) give(ranked.filter((i) => !sprint.includes(i)));
    if (rest <= 0.5 && sprint.length) {
      const targets = originalTargets.map((o, i) => o + extra[i]);
      const caps = days.map((d) => (d.isBuffer ? 0 : d.capacity));
      const p = finalizePlan(planFromTargets(base, targets, { capacities: caps }), days, caps);
      const sprintDays = sprint.filter((i) => extra[i] > 1).sort((a, b) => a - b);
      add(
        "weekend_sprint",
        "Free-day sprint",
        `Keep your normal days and add about ${Math.round(extra[sprintDays[0]] || 0)}–${Math.round(Math.max(...sprintDays.map((i) => extra[i])))} minutes on ${sprintDays.length} lighter day${sprintDays.length === 1 ? "" : "s"} (${sprintDays.map((i) => `${wd(days[i].date)} day ${days[i].dayNo}`).join(", ")}).`,
        p,
        { sprintDays: sprintDays.map((i) => days[i].dayNo).join(","), finishDay: p.finishDay },
      );
    }
  }

  // 4. Lighter mode for part of what is left, only when the plain spread is not comfortable.
  const light = LIGHTER[mode];
  if (light && behindMin > 0.5 && (spread.status !== "comfortable" || spread.load > COMFORTABLE)) {
    const hs = hybridSplit(input, mode, light);
    if (hs) {
      const lp = plan({ ...base, minutes: hs.minutes }, { hiLimit: hi });
      const [a] = juzRange(index.meta, Math.max(1, Math.min(30, juzOf(index.meta, atoms[0]))));
      void a;
      const fromJuz = juzOf(index.meta, atoms[0]);
      const toJuz = hs.juz - 1;
      const keep = hs.juz <= 30 ? `keep ${MODE_NAME[mode]} for Juz ${hs.juz}–30` : "";
      add(
        "lighter_mode",
        `Switch some juz to ${MODE_NAME[light]}`,
        `Use ${MODE_NAME[light]} for Juz ${fromJuz}–${Math.max(fromJuz, toJuz)}${keep ? ", " + keep : ""}. This brings the load down to ${Math.round(lp.load * 100)}%.`,
        lp,
        { fromJuz, toJuz, keepFromJuz: hs.juz, light, heavy: mode, load: Math.round(lp.load * 100) },
      );
    }
  }

  const ok = options.find((o) => !o.needsAcceptance);
  const fallback = [...options].sort((a, b) => a.maxIncrease - b.maxIncrease)[0];
  return { remainingMin: required, behindMin, behindPages, options, recommended: (ok ?? fallback)?.id ?? null };
}

// ------------------------------------------------------------------------------------------ feasibility
export interface Suggestion {
  id: string;
  title: string;
  detail: string;
  /** Load after applying the suggestion (0..), when it can be computed. */
  resultingLoad?: number;
}

/** Ranked by the smallest change to the user's life. Pure arithmetic over the same capacity numbers the planner uses. */
export function feasibilitySuggestions(args: {
  index: QuranIndex;
  weights: QuranWeights;
  atoms: number[];
  mode: Mode;
  lang: Lang;
  speed: number;
  days: DayCapacity[];
  prefs: Prefs;
  granularity: Granularity;
}): Suggestion[] {
  const { index, weights, atoms, mode, lang, speed, days, prefs, granularity } = args;
  const minutes = atomMinutes(index, weights, mode, lang, speed);
  const required = atoms.reduce((s, a) => s + minutes[a], 0);
  const planning = days.filter((d) => !d.isBuffer);
  const capPlan = planning.reduce((s, d) => s + d.capacity, 0);
  const capAll = days.reduce((s, d) => s + d.capacity, 0);
  const load = capPlan > 0 ? required / capPlan : Infinity;
  const out: Suggestion[] = [];
  if (load <= COMFORTABLE) return out;

  const bufDays = days.length - planning.length;
  if (bufDays > 0 && required <= capAll) {
    out.push({ id: "use_buffer", title: "Use the buffer days", detail: `Lowering the buffer from ${bufDays} to 0 days gives ${fmtHours(capAll)} usable: ${Math.round((required / capAll) * 100)}% load.`, resultingLoad: required / capAll });
  }
  const need = required / COMFORTABLE - capPlan;
  if (need > 0 && planning.length) {
    const perDay = need / planning.length / (0.6 * prefs.focus);
    out.push({ id: "add_time", title: "Free up a little time", detail: `Adding about ${Math.ceil(perDay / 5) * 5} minutes a day after Taraweeh (or on free days) makes this comfortable.` });
  }
  const light = LIGHTER[mode];
  if (light) {
    const input: ReplanInput = { index, weights, atoms, mode, lang, speed, days, originalTargets: days.map(() => 0), granularity, prefs };
    const hs = hybridSplit(input, mode, light);
    if (hs && hs.juz <= 30) {
      const fromJuz = juzOf(index.meta, atoms[0]);
      out.push({ id: "hybrid", title: `Hybrid: ${MODE_NAME[light]} + ${MODE_NAME[mode]} for Juz ${hs.juz}–30`, detail: `Use ${MODE_NAME[light]} for Juz ${fromJuz}–${hs.juz - 1} and keep ${MODE_NAME[mode]} for the last ${31 - hs.juz} juz.`, resultingLoad: COMFORTABLE });
    }
    const lighterMin = atoms.reduce((s, a) => s + atomMinutes(index, weights, light, lang, speed)[a], 0);
    out.push({ id: "lighter", title: `Switch to ${MODE_NAME[light]}`, detail: `${MODE_NAME[light]} needs ${fmtHours(lighterMin)}: ${Math.round((lighterMin / capPlan) * 100)}% load.`, resultingLoad: lighterMin / capPlan });
  }
  if (capPlan > 0) {
    const perDay = capPlan / planning.length;
    const daysNeeded = Math.ceil(required / COMFORTABLE / perDay);
    if (daysNeeded > days.length) out.push({ id: "extend", title: "Extend beyond Ramadan", detail: `At your current free time this needs about ${daysNeeded} days. Finish after Eid and keep the habit going.` });
  }
  return out;
}

// re-exported for tests
export { allocate };
