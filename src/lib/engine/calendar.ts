import type { DayCapacity, DayInput, PrayerMinutes, Prefs, Routine, TimeBlock } from "./types";
import { buildCapacity } from "./timeModel";

export const RAMADAN_DAYS = 30;

const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const toISO = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toISO(parse(iso) + n * 86400000);
export const weekdayOf = (iso: string) => new Date(parse(iso)).getUTCDay();
export const diffDays = (a: string, b: string) => Math.round((parse(b) - parse(a)) / 86400000);

export interface DayOverride {
  date: string;
  /** Extra busy interval (minutes since midnight), e.g. a wedding 19:00-23:00. */
  busyFrom: number;
  busyTo: number;
  note?: string;
}

/** The routine that applies on a date: explicit date assignment first, else the first routine listing that weekday. */
export function routineFor(routines: Routine[], date: string, dateAssignments: Record<string, string> = {}): Routine | undefined {
  const id = dateAssignments[date];
  if (id) return routines.find((r) => r.id === id);
  const wd = weekdayOf(date);
  return routines.find((r) => r.days.includes(wd));
}

// Incoming assignments own their weekdays. Keep displaced routines reusable.
export function assignWeekdays(existing: Routine[], incoming: Routine[]): Routine[] {
  const taken = new Set<number>();
  const ids = new Set(incoming.map(r => r.id));
  return [...incoming, ...existing.filter(r => !ids.has(r.id))].map(r => {
    const days = r.days.filter(d => !taken.has(d));
    days.forEach(d => taken.add(d));
    return { ...r, days };
  });
}

export function dayInputs(args: {
  startDate: string;
  days?: number;
  prayersFor: (iso: string) => PrayerMinutes;
  routines: Routine[];
  dateAssignments?: Record<string, string>;
  overrides?: DayOverride[];
  /** First day number to generate (1-based). */
  fromDay?: number;
}): DayInput[] {
  const n = args.days ?? RAMADAN_DAYS;
  const out: DayInput[] = [];
  for (let d = args.fromDay ?? 1; d <= n; d++) {
    const date = addDays(args.startDate, d - 1);
    const r = routineFor(args.routines, date, args.dateAssignments);
    const blocks: TimeBlock[] = [...(r?.blocks ?? [])];
    for (const o of args.overrides ?? []) {
      if (o.date === date) blocks.push({ id: `ov-${date}-${o.busyFrom}`, type: "custom", label: o.note ?? "Busy", start: o.busyFrom, end: o.busyTo });
    }
    out.push({ date, dayNo: d, weekday: weekdayOf(date), prayers: args.prayersFor(date), blocks });
  }
  return out;
}

export function capacities(inputs: DayInput[], prefs: Prefs, bufferDays: number): DayCapacity[] {
  const lastPlanning = inputs.length - bufferDays;
  return inputs.map((d, i) => buildCapacity(d, prefs, i >= lastPlanning && bufferDays > 0));
}
