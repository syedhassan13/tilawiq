import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_PREFS, atomMinutes, capacities, dayInputs, makeIndex, type DayCapacity, type Prefs, type QuranMeta, type QuranWeights, type Routine } from "@/lib/engine";
import { cityById, prayerMinutes } from "@/lib/prayer";
import { templateById } from "@/lib/routines";

const q = (f: string) => JSON.parse(readFileSync(join(__dirname, "..", "public", "quran", f), "utf8"));
export const meta: QuranMeta = q("meta.json");
export const weights: QuranWeights = q("weights.json");
export const index = makeIndex(meta, weights);
export const allAtoms = Array.from({ length: meta.total }, (_, i) => i);
export const START = "2027-02-08";
export const karachi = cityById("karachi");
export const prayersFor = (iso: string) => prayerMinutes(iso, karachi);

export function routinesFor(...ids: string[]): Routine[] {
  return ids.map((id, i) => {
    const r = templateById(id).build();
    // test routines apply to every weekday so scenarios are about the routine, not the calendar
    return { ...r, id: `t-${id}`, days: i === 0 ? [0, 1, 2, 3, 4, 5, 6] : r.days };
  });
}

export function makeDays(routines: Routine[], prefs: Prefs = DEFAULT_PREFS, bufferDays = 2, fromDay = 1, n = 30): DayCapacity[] {
  return capacities(dayInputs({ startDate: START, days: n, prayersFor, routines, fromDay }), prefs, bufferDays).map((d) => d);
}

export const minutesFor = (mode: "recitation" | "tarjuma" | "tafsir", speed = 1, lang: "en" | "ur" = "en") => atomMinutes(index, weights, mode, lang, speed);
