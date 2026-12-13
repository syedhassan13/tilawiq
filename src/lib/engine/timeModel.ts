import type { AnchorName, DayCapacity, DayInput, Prefs, ReadingPref, SlotKind, TimeBlock, Window } from "./types";

const DAY = 1440;
interface Iv {
  s: number;
  e: number;
}

const QUALITY: Record<SlotKind, number> = {
  after_fajr: 1.0,
  before_iftar: 0.8,
  after_taraweeh: 0.6,
  gap: 0.5,
  night: 0.5,
  preferred: 1.0,
};

/** A block that wraps midnight becomes two intervals on the same day (routines repeat daily). */
export function blockIntervals(b: Pick<TimeBlock, "start" | "end">): Iv[] {
  if (b.end > b.start) return [{ s: b.start, e: b.end }];
  if (b.end === b.start) return [];
  return [
    { s: b.start, e: DAY },
    { s: 0, e: b.end },
  ];
}

function union(ivs: Iv[]): Iv[] {
  const a = ivs.filter((x) => x.e > x.s).map((x) => ({ s: Math.max(0, x.s), e: Math.min(DAY, x.e) })).sort((x, y) => x.s - y.s);
  const out: Iv[] = [];
  for (const x of a) {
    const last = out[out.length - 1];
    if (last && x.s <= last.e) last.e = Math.max(last.e, x.e);
    else out.push({ ...x });
  }
  return out;
}

function subtract(base: Iv, busy: Iv[]): Iv[] {
  const out: Iv[] = [];
  let cur = base.s;
  for (const b of busy) {
    if (b.e <= cur) continue;
    if (b.s >= base.e) break;
    if (b.s > cur) out.push({ s: cur, e: Math.min(b.s, base.e) });
    cur = Math.max(cur, b.e);
  }
  if (cur < base.e) out.push({ s: cur, e: base.e });
  return out;
}

/** Busy intervals implied by prayers, Sehri, Iftar and Taraweeh for a day (excludes routine blocks). */
export function anchorBusy(day: DayInput, prefs: Prefs): Iv[] {
  const p = day.prayers;
  const pb = prefs.prayerBuffer;
  const friday = day.weekday === 5;
  const ivs: Iv[] = [
    { s: p.fajr - prefs.sehriLead, e: p.fajr + pb },
    { s: p.dhuhr, e: p.dhuhr + (friday ? prefs.jumuahMinutes : pb) },
    { s: p.asr, e: p.asr + pb },
    { s: p.maghrib, e: p.maghrib + prefs.iftarBuffer },
    { s: p.isha, e: p.isha + pb },
  ];
  if (prefs.taraweeh) {
    const s = p.isha + prefs.taraweehOffset;
    ivs.push({ s, e: s + prefs.taraweehDuration });
  }
  return ivs;
}

/** Clock minute of an anchor on a given day. */
export function anchorMinute(day: DayInput, prefs: Prefs, a: AnchorName): number {
  const p = day.prayers;
  switch (a) {
    case "sehri":
      return p.fajr - prefs.sehriLead;
    case "taraweeh":
      return prefs.taraweeh ? p.isha + prefs.taraweehOffset + prefs.taraweehDuration : p.isha + prefs.prayerBuffer;
    default:
      return p[a];
  }
}

/** The concrete [start, end) of a reading preference on a day (clamped to the day). */
export function resolveReadingPref(day: DayInput, prefs: Prefs, r: ReadingPref): Iv {
  let s: number;
  if (r.when === "exact") s = r.at;
  else {
    const t = anchorMinute(day, prefs, r.anchor ?? "fajr");
    s = r.when === "after" ? t + r.at : t - r.at - r.minutes;
  }
  return { s: Math.max(0, s), e: Math.min(DAY, s + r.minutes) };
}

/** Cut windows at the edges of the person's preferred reading times; the parts inside become "preferred" windows. */
function applyReadingPrefs(ws: Window[], prefIvs: Iv[]): Window[] {
  const pref = union(prefIvs);
  if (!pref.length) return ws;
  const out: Window[] = [];
  for (const w of ws) {
    let cur = w.start;
    for (const p of pref) {
      if (p.e <= cur) continue;
      if (p.s >= w.end) break;
      if (p.s > cur) out.push({ ...w, start: cur, end: p.s });
      const s = Math.max(cur, p.s);
      const e = Math.min(w.end, p.e);
      out.push({ start: s, end: e, quality: QUALITY.preferred, kind: "preferred" });
      cur = e;
    }
    if (cur < w.end) out.push({ ...w, start: cur, end: w.end });
  }
  out.sort((a, b) => a.start - b.start);
  const merged: Window[] = [];
  for (const w of out) {
    const last = merged[merged.length - 1];
    if (last && last.end === w.start && last.kind === w.kind) last.end = w.end;
    else merged.push({ ...w });
  }
  return merged;
}

/** Free reading windows for one day, split at the zone anchors and scored by quality. */
export function buildWindows(day: DayInput, prefs: Prefs): Window[] {
  const p = day.prayers;
  const pb = prefs.prayerBuffer;
  const busy = union([...day.blocks.flatMap(blockIntervals), ...anchorBusy(day, prefs)]);
  const free = subtract({ s: 0, e: DAY }, busy);

  const taraweehEnd = prefs.taraweeh ? p.isha + prefs.taraweehOffset + prefs.taraweehDuration : p.isha + pb;
  const sehriStart = p.fajr - prefs.sehriLead;
  // Zone boundaries (ascending) - each zone has one kind.
  const zones: { s: number; e: number; kind: SlotKind }[] = [
    { s: 0, e: sehriStart, kind: "night" },
    { s: sehriStart, e: p.fajr + pb, kind: "night" },
    { s: p.fajr + pb, e: p.fajr + pb + 120, kind: "after_fajr" },
    { s: p.fajr + pb + 120, e: p.asr, kind: "gap" },
    { s: p.asr, e: p.maghrib, kind: "before_iftar" },
    { s: p.maghrib, e: p.isha, kind: "gap" },
    { s: p.isha, e: taraweehEnd, kind: "gap" },
    { s: taraweehEnd, e: DAY, kind: "after_taraweeh" },
  ];

  const out: Window[] = [];
  for (const f of free) {
    for (const z of zones) {
      const s = Math.max(f.s, z.s);
      const e = Math.min(f.e, z.e);
      if (e - s <= 0) continue;
      const bonus = prefs.preferredSlots.includes(z.kind) ? 0.1 : 0;
      out.push({ start: s, end: e, quality: Math.min(1, QUALITY[z.kind] + bonus), kind: z.kind });
    }
  }
  // Merge adjacent same-kind windows (a free interval may have been cut by a zone boundary of equal kind) and drop short ones.
  const merged: Window[] = [];
  for (const w of out.sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && last.end === w.start && last.kind === w.kind) last.end = w.end;
    else merged.push({ ...w });
  }
  const prefIvs = (prefs.readingPrefs ?? []).map((r) => resolveReadingPref(day, prefs, r));
  return applyReadingPrefs(merged, prefIvs).filter((w) => w.end - w.start >= prefs.minSession);
}

export const windowCapacity = (ws: Window[], focus: number, share = 1) => ws.reduce((s, w) => s + (w.end - w.start) * w.quality * focus, 0) * share;

export function buildCapacity(day: DayInput, prefs: Prefs, isBuffer = false): DayCapacity {
  const windows = buildWindows(day, prefs);
  return { date: day.date, dayNo: day.dayNo, windows, capacity: windowCapacity(windows, prefs.focus, prefs.share), isBuffer };
}

export const hhmm = (m: number) => {
  const mm = ((Math.round(m) % DAY) + DAY) % DAY;
  return `${String(Math.floor(mm / 60)).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}`;
};
export const parseHHMM = (s: string): number => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + (m || 0);
};
