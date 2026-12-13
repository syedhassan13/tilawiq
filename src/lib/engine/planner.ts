import type { DayCapacity, Granularity, LoadStatus, PlanResult, PlannedDay, PlannedSession, Prefs, Window } from "./types";
import type { QuranIndex } from "./quran";

export interface PlanInput {
  index: QuranIndex;
  /** Ordered remaining ayah indexes (global). Need not be contiguous. */
  atoms: number[];
  /** Minutes to read each ayah, indexed by GLOBAL ayah index, already scaled by the reader's speed. */
  minutes: number[];
  /** Days to plan (remaining days of the plan, in order). Buffer days are the reserved slack at the end. */
  days: DayCapacity[];
  granularity: Granularity;
  prefs: Prefs;
}

export const COMFORTABLE = 0.85;
const TOL = 0.1; // snap tolerance: +/-10 % of the day's target

// ------------------------------------------------------------------------------------------ helpers
export function prefix(atoms: number[], minutes: number[]): number[] {
  const P = new Array<number>(atoms.length + 1);
  P[0] = 0;
  for (let i = 0; i < atoms.length; i++) P[i + 1] = P[i] + minutes[atoms[i]];
  return P;
}

/** Natural-boundary rank of cutting after atom k-1: 3 best, 0 = mid-ruku/mid-page. */
function cutRank(input: PlanInput, k: number): number {
  const { atoms, index, granularity } = input;
  const n = atoms.length;
  if (k >= n) return 3;
  const a = atoms[k - 1];
  if (atoms[k] !== a + 1) return 3; // next atom is not the following ayah (already completed) - natural gap
  const ruku = index.isRukuStart[a + 1] === 1;
  const page = index.isPageStart[a + 1] === 1;
  if (granularity === "ruku") return ruku ? 3 : page ? 2 : 0;
  return page ? 3 : ruku ? 2 : 0;
}

/** Index k in [lo,hi] whose prefix P[k] is nearest to c. */
function nearest(P: number[], c: number, lo: number, hi: number): number {
  let a = lo;
  let b = hi;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (P[mid] < c) a = mid + 1;
    else b = mid;
  }
  // a = first k with P[k] >= c (or hi)
  if (a > lo && Math.abs(P[a - 1] - c) <= Math.abs(P[a] - c)) return a - 1;
  return a;
}

/** Pick the cut k in [lo,hi] near cumulative position c: best boundary rank inside +/-tol, else nearest. */
function snapCut(P: number[], c: number, tol: number, lo: number, hi: number, rank: (k: number) => number): number {
  const k0 = nearest(P, c, lo, hi);
  let best = k0;
  let bestRank = rank(k0);
  let bestDist = Math.abs(P[k0] - c);
  for (let dir = -1; dir <= 1; dir += 2) {
    for (let k = k0 + dir; k >= lo && k <= hi && Math.abs(P[k] - c) <= tol; k += dir) {
      const r = rank(k);
      const d = Math.abs(P[k] - c);
      if (r > bestRank || (r === bestRank && d < bestDist)) {
        best = k;
        bestRank = r;
        bestDist = d;
      }
    }
  }
  return best;
}

// ------------------------------------------------------------------------------------------ allocation
/**
 * Water-filling: distribute `required` minutes across days in proportion to headroom, keeping every active day
 * at least `minDaily` and at most its limit. If the limits cannot hold the requirement the result is
 * proportional to the limits and exceeds them (the caller flags it as over capacity).
 */
export function allocate(required: number, caps: number[], minDaily: number, hiLimit?: number[]): { targets: number[]; fits: boolean } {
  const n = caps.length;
  const hi = caps.map((c, i) => Math.max(0, Math.min(c, hiLimit?.[i] ?? Infinity)));
  const sumHi = hi.reduce((a, b) => a + b, 0);
  if (required <= 0) return { targets: new Array(n).fill(0), fits: true };
  if (sumHi <= 0) {
    // no capacity anywhere: spread evenly so the plan still finishes; everything is over capacity
    return { targets: new Array(n).fill(required / Math.max(n, 1)), fits: false };
  }
  if (required > sumHi + 1e-9) {
    const sumCap = caps.reduce((a, b) => a + b, 0);
    const base = sumCap > 0 ? caps : new Array(n).fill(1);
    const s = base.reduce((a: number, b: number) => a + b, 0);
    return { targets: base.map((c: number) => (required * c) / s), fits: false };
  }
  const t = hi.map((h) => (required * h) / sumHi);
  const activeCount = hi.filter((h) => h > 0).length;
  const lo = hi.map((h) => Math.min(minDaily, h));
  const sumLo = lo.reduce((a, b) => a + b, 0);
  const scale = sumLo > required ? required / sumLo : 1;
  const loS = lo.map((l) => l * scale);
  if (activeCount > 0) {
    const fixed = new Array(n).fill(false);
    for (let iter = 0; iter < 12; iter++) {
      let deficit = 0;
      for (let d = 0; d < n; d++) {
        if (!fixed[d] && hi[d] > 0 && t[d] < loS[d]) {
          deficit += loS[d] - t[d];
          t[d] = loS[d];
          fixed[d] = true;
        }
      }
      if (deficit <= 1e-9) break;
      let head = 0;
      for (let d = 0; d < n; d++) if (!fixed[d]) head += Math.max(0, t[d] - loS[d]);
      if (head <= 1e-9) break;
      const take = Math.min(deficit, head);
      for (let d = 0; d < n; d++) if (!fixed[d]) t[d] -= (take * Math.max(0, t[d] - loS[d])) / head;
    }
  }
  return { targets: t, fits: true };
}

// ------------------------------------------------------------------------------------------ packing
function chunkWindows(ws: Window[], maxSession: number): Window[] {
  const out: Window[] = [];
  for (const w of ws) {
    for (let s = w.start; s < w.end; s += maxSession) {
      const e = Math.min(w.end, s + maxSession);
      if (e - s >= 1) out.push({ ...w, start: s, end: e });
    }
  }
  return out;
}

export function packSessions(windows: Window[], readingMin: number, prefs: Prefs): { sessions: Omit<PlannedSession, "from" | "to">[]; overflow: number } {
  const chunks = chunkWindows(windows, prefs.maxSession).sort((a, b) => b.quality - a.quality || Number(b.kind === "preferred") - Number(a.kind === "preferred") || a.start - b.start);
  let remaining = readingMin;
  const chosen: Omit<PlannedSession, "from" | "to">[] = [];
  for (const c of chunks) {
    if (remaining < 1 || chosen.length >= prefs.maxSessionsPerDay) break;
    const per = c.quality * prefs.focus;
    const len = c.end - c.start;
    let clock = Math.min(len, remaining / per);
    if (clock < prefs.minSession) clock = Math.min(len, prefs.minSession);
    clock = Math.max(1, Math.ceil(clock));
    clock = Math.min(clock, len);
    const reading = clock * per;
    chosen.push({ start: c.start, end: c.start + clock, kind: c.kind, quality: c.quality, readingMin: reading });
    remaining -= reading;
  }
  chosen.sort((a, b) => a.start - b.start);
  return { sessions: chosen, overflow: Math.max(0, remaining) };
}

// ------------------------------------------------------------------------------------------ plan from targets
export function planFromTargets(input: PlanInput, targets: number[], loadInfo?: { usedBufferDays?: boolean; capacities?: number[] }): PlanResult {
  const { atoms, days, prefs } = input;
  const n = atoms.length;
  const P = prefix(atoms, input.minutes);
  const total = P[n];
  const D = days.length;
  const sumT = targets.reduce((a, b) => a + b, 0);
  let lastActive = -1;
  for (let d = 0; d < D; d++) if (targets[d] > 1e-9) lastActive = d;
  if (lastActive < 0) lastActive = D - 1;

  const rank = (k: number) => cutRank(input, k);
  const ends: number[] = [];
  let prev = 0;
  let cum = 0;
  for (let d = 0; d < D; d++) {
    let end: number;
    if (d >= lastActive) end = n;
    else {
      cum += targets[d];
      const c = sumT > 0 ? (cum / sumT) * total : 0;
      end = n === 0 ? 0 : snapCut(P, c, TOL * targets[d], prev, n, rank);
    }
    end = Math.max(end, prev);
    ends.push(end);
    prev = end;
  }

  const out: PlannedDay[] = [];
  let start = 0;
  for (let d = 0; d < D; d++) {
    const end = ends[d];
    const day = days[d];
    const dayMin = P[end] - P[start];
    const has = end > start;
    const { sessions: raw, overflow } = has ? packSessions(day.windows, dayMin, prefs) : { sessions: [], overflow: 0 };
    // split the day's ayahs between its sessions by reading minutes
    const sessions: PlannedSession[] = [];
    if (has && raw.length) {
      const sumRead = raw.reduce((a, s) => a + s.readingMin, 0);
      let sPrev = start;
      let cumS = 0;
      raw.forEach((s, i) => {
        cumS += s.readingMin;
        let sEnd: number;
        if (i === raw.length - 1) sEnd = end;
        else {
          const c = P[start] + (cumS / sumRead) * dayMin;
          sEnd = snapCut(P, c, TOL * (s.readingMin || 1), sPrev, end, rank);
        }
        sEnd = Math.max(sEnd, sPrev);
        if (sEnd > sPrev) sessions.push({ ...s, from: atoms[sPrev], to: atoms[sEnd - 1] });
        sPrev = sEnd;
      });
      // an empty snap can orphan ayahs at the tail; keep ranges contiguous by extending the last session
      if (sessions.length && sPrev < end) sessions[sessions.length - 1].to = atoms[end - 1];
    }
    out.push({
      dayNo: day.dayNo,
      date: day.date,
      isBuffer: day.isBuffer,
      from: has ? atoms[start] : -1,
      to: has ? atoms[end - 1] : -1,
      ayahCount: end - start,
      targetMin: targets[d] ?? 0,
      minutes: dayMin,
      capacity: day.capacity,
      overCapacity: has && (dayMin > day.capacity * 1.0001 + 0.01 || overflow > 0.5),
      sessions,
    });
    start = end;
  }

  const capacityMin = days.reduce((s, d) => s + d.capacity, 0);
  return {
    days: out,
    requiredMin: total,
    capacityMin,
    load: capacityMin > 0 ? total / capacityMin : Infinity,
    status: "comfortable",
    usedBufferDays: !!loadInfo?.usedBufferDays,
    finishDay: finishDayOf(out),
    scheduled: out.reduce((s, d) => s + d.ayahCount, 0),
    explanation: [],
  };
}

export function finishDayOf(days: PlannedDay[]): number {
  let f = days.length ? days[0].dayNo : 0;
  for (const d of days) if (d.ayahCount > 0) f = d.dayNo;
  return f;
}

export function statusOf(load: number): LoadStatus {
  return load <= COMFORTABLE ? "comfortable" : load <= 1 ? "tight" : "infeasible";
}

export const fmtHours = (min: number) => (min >= 90 ? `${(min / 60).toFixed(1)} h` : `${Math.round(min)} min`);

// ------------------------------------------------------------------------------------------ public: plan()
export interface PlanOptions {
  /** Per-day upper bound on minutes (e.g. original target * 1.25 in re-plans). */
  hiLimit?: number[];
  /** Plan over buffer days too (used when the plan cannot fit otherwise). */
  includeBuffer?: boolean;
}

export function plan(input: PlanInput, opts: PlanOptions = {}): PlanResult {
  const { atoms, days, prefs } = input;
  const required = prefix(atoms, input.minutes)[atoms.length];
  const capPlan = days.reduce((s, d) => s + (d.isBuffer ? 0 : d.capacity), 0);
  const capAll = days.reduce((s, d) => s + d.capacity, 0);
  const loadPlan = capPlan > 0 ? required / capPlan : required > 0 ? Infinity : 0;

  let useBuffer = !!opts.includeBuffer;
  if (!useBuffer && loadPlan > 1 && capAll > capPlan) useBuffer = true;
  const caps = days.map((d) => (d.isBuffer && !useBuffer ? 0 : d.capacity));
  const alloc = allocate(required, caps, prefs.minDaily, opts.hiLimit);
  const r = planFromTargets(input, alloc.targets, { usedBufferDays: useBuffer && days.some((d) => d.isBuffer), capacities: caps });
  return finalizePlan(r, days, caps);
}

/** Fill in load, status and explanation given the capacities the plan was allowed to use. */
export function finalizePlan(r: PlanResult, days: DayCapacity[], caps: number[]): PlanResult {
  const effectiveCap = caps.reduce((a, b) => a + b, 0);
  const load = effectiveCap > 0 ? r.requiredMin / effectiveCap : r.requiredMin > 0 ? Infinity : 0;
  r.load = load;
  r.capacityMin = effectiveCap;
  r.status = statusOf(load);
  if (r.usedBufferDays && r.status === "comfortable") r.status = "tight";
  r.explanation = explainPlan(r, days);
  return r;
}

export function explainPlan(r: PlanResult, days: DayCapacity[]): string[] {
  const out: string[] = [];
  out.push(`You need ${fmtHours(r.requiredMin)} of reading and have ${fmtHours(r.capacityMin)} usable: ${Number.isFinite(r.load) ? Math.round(r.load * 100) : "∞"}% load.`);
  const buf = days.filter((d) => d.isBuffer).length;
  if (r.usedBufferDays) out.push(`Your ${buf} buffer day${buf === 1 ? "" : "s"} are used so the plan still finishes on day ${r.finishDay}.`);
  else if (buf) out.push(`${buf} buffer day${buf === 1 ? "" : "s"} are kept free at the end, so you finish by day ${r.finishDay}.`);
  if (r.status === "infeasible") out.push("This does not fit your free time. See the suggestions to make it fit.");
  return out;
}
