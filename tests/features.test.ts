import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_PREFS, buildWindows, dayInputs, plan as makePlan, weekdayOf, type DayInput, type Prefs, type ReadingPref } from "@/lib/engine";
import { rangeLabel, paraRukuLabel, pageLabel } from "@/lib/describe";
import { defaultsForCountry, prayerMinutes, ramadanTimes, type City } from "@/lib/prayer";
import { weekTimetable, planRows, type TimesCtx } from "@/lib/timetable";
import { buildPlan, makeCore } from "@/lib/planning";
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from "@/lib/store";
import { karachi, meta, minutesFor, prayersFor, routinesFor, START, weights, index, allAtoms } from "./fixtures";

const ayah = (s: number, a: number) => meta.suras[s - 1].start + a - 1;

describe("plain-words Quran ranges", () => {
  it("names whole surahs, partial surahs and ranges across surahs", () => {
    expect(rangeLabel(meta, ayah(1, 1), ayah(1, 7))).toBe("Surah Al-Faatiha");
    expect(rangeLabel(meta, ayah(2, 146), ayah(2, 252))).toBe("Al-Baqara, verses 146–252");
    expect(rangeLabel(meta, ayah(2, 5), ayah(2, 5))).toBe("Al-Baqara, verse 5");
    expect(rangeLabel(meta, ayah(1, 1), ayah(2, 145))).toBe("Al-Faatiha to Al-Baqara, verse 145");
    expect(rangeLabel(meta, ayah(2, 253), ayah(3, 92))).toBe("Al-Baqara from verse 253 to Aal-i-Imraan, verse 92");
    expect(rangeLabel(meta, ayah(1, 1), ayah(2, 286))).toBe("Al-Faatiha to Al-Baqara");
  });
  it("has no arrows or colon references left in the labels people read", () => {
    const l = [rangeLabel(meta, 0, 400), paraRukuLabel(meta, 0, 400), pageLabel(meta, 0, 400)].join(" ");
    expect(l).not.toMatch(/→|\d:\d/);
  });
});

describe("worldwide prayer settings", () => {
  it("picks a sensible method and Asr for a country", () => {
    expect(defaultsForCountry("PK")).toEqual({ method: "Karachi", madhab: "Hanafi" });
    expect(defaultsForCountry("SA")).toEqual({ method: "UmmAlQura", madhab: "Shafi" });
    expect(defaultsForCountry("US").method).toBe("NorthAmerica");
    expect(defaultsForCountry("ID").method).toBe("Singapore");
    expect(defaultsForCountry(undefined).method).toBe("MuslimWorldLeague");
  });
  it("computes ordered prayer times for a city anywhere, in that city's time zone", () => {
    const sydney: City = { id: "sy", name: "Sydney", country: "Australia", cc: "AU", lat: -33.8688, lng: 151.2093, tz: "Australia/Sydney" };
    const p = prayerMinutes("2027-02-08", sydney, defaultsForCountry("AU"));
    expect(p.fajr).toBeLessThan(p.sunrise);
    expect(p.sunrise).toBeLessThan(p.dhuhr);
    expect(p.dhuhr).toBeLessThan(p.asr);
    expect(p.asr).toBeLessThan(p.maghrib);
    expect(p.maghrib).toBeLessThan(p.isha);
    expect(p.dhuhr).toBeGreaterThan(11 * 60 + 30); // local solar noon, not the test machine's clock
    expect(p.dhuhr).toBeLessThan(13 * 60 + 30);
  });
  it("Hanafi Asr is later than Shafi'i Asr and nothing else moves", () => {
    const h = prayerMinutes("2027-02-08", karachi, { madhab: "Hanafi" });
    const s = prayerMinutes("2027-02-08", karachi, { madhab: "Shafi" });
    expect(h.asr).toBeGreaterThan(s.asr);
    expect(h.fajr).toBe(s.fajr);
    expect(h.maghrib).toBe(s.maghrib);
  });
  it("gives 30 days of Sehri/Iftar times (Sehri = Fajr, Iftar = Maghrib)", () => {
    const t = ramadanTimes(START, karachi, {});
    expect(t).toHaveLength(30);
    expect(t[0].date).toBe(START);
    expect(t[0].sehri).toBe(t[0].fajr);
    expect(t[0].iftar).toBe(t[0].maghrib);
    expect(t[29].iftar).toBeGreaterThan(t[0].iftar); // days lengthen after February
  });
  it("loads every country file the picker offers", () => {
    const list = JSON.parse(readFileSync(join(__dirname, "..", "public", "geo", "countries.json"), "utf8")) as { c: string; n: string; k: number }[];
    expect(list.length).toBeGreaterThan(200);
    for (const c of list.filter((x) => ["PK", "IN", "US", "GB", "SA", "ID"].includes(x.c))) {
      const f = JSON.parse(readFileSync(join(__dirname, "..", "public", "geo", `${c.c}.json`), "utf8"));
      expect(f.c.length).toBe(c.k);
      expect(f.tz.length).toBeGreaterThan(0);
    }
  });
});

describe("reading times the person chooses", () => {
  const day = (): DayInput => dayInputs({ startDate: START, days: 1, prayersFor, routines: routinesFor("weekend") })[0];
  const withPref = (...rp: ReadingPref[]): Prefs => ({ ...DEFAULT_PREFS, readingPrefs: rp });

  it("turns the chosen slot into a 'preferred' window at the right clock time", () => {
    const d = day();
    const fajr = d.prayers.fajr;
    const prefs = withPref({ id: "a", when: "after", anchor: "asr", at: 20, minutes: 30 });
    const w = buildWindows(d, prefs).filter((x) => x.kind === "preferred");
    expect(w.length).toBeGreaterThan(0);
    const asr = d.prayers.asr;
    expect(Math.min(...w.map((x) => x.start))).toBeGreaterThanOrEqual(asr + 20);
    expect(Math.max(...w.map((x) => x.end))).toBeLessThanOrEqual(asr + 50);
    void fajr;
  });
  it("supports an exact clock time and 'before' an anchor", () => {
    const d = day();
    const exact = buildWindows(d, withPref({ id: "e", when: "exact", at: 21 * 60 + 30, minutes: 20 })).filter((x) => x.kind === "preferred");
    expect(exact.map((x) => [x.start, x.end])).toContainEqual([21 * 60 + 30, 21 * 60 + 50]);
    const before = buildWindows(d, withPref({ id: "b", when: "before", anchor: "maghrib", at: 10, minutes: 30 })).filter((x) => x.kind === "preferred");
    const mg = d.prayers.maghrib;
    expect(Math.max(...before.map((x) => x.end))).toBeLessThanOrEqual(mg - 10);
    expect(Math.min(...before.map((x) => x.start))).toBeGreaterThanOrEqual(mg - 40);
  });
  it("never schedules reading over a prayer even if the chosen time overlaps one", () => {
    const d = day();
    const prefs = withPref({ id: "x", when: "exact", at: d.prayers.dhuhr, minutes: 40 }); // right on Dhuhr
    for (const w of buildWindows(d, prefs)) expect(w.start >= d.prayers.dhuhr + prefs.prayerBuffer || w.end <= d.prayers.dhuhr).toBe(true);
  });
  it("fills the chosen time first when the plan is packed", () => {
    const days = dayInputs({ startDate: START, days: 30, prayersFor, routines: routinesFor("weekend") });
    const prefs = withPref({ id: "a", when: "after", anchor: "asr", at: 20, minutes: 45 });
    const caps = days.map((d, i) => ({ date: d.date, dayNo: d.dayNo, windows: buildWindows(d, prefs), capacity: 0, isBuffer: i >= 28 }));
    caps.forEach((c) => (c.capacity = c.windows.reduce((s, w) => s + (w.end - w.start) * w.quality * prefs.focus, 0)));
    const p = makePlan({ index, atoms: allAtoms, minutes: minutesFor("recitation"), days: caps, granularity: "page", prefs });
    const withSessions = p.days.filter((d) => d.sessions.length);
    const hit = withSessions.filter((d) => d.sessions.some((s) => s.kind === "preferred"));
    expect(hit.length / withSessions.length).toBeGreaterThan(0.9);
    expect(p.days.reduce((s, d) => s + d.ayahCount, 0)).toBe(6236);
  });
});

describe("weekly timetable", () => {
  const core = makeCore(meta, weights);
  const times: TimesCtx = { city: karachi, method: "Karachi", madhab: "Hanafi", startDate: START };
  const settings = { ...DEFAULT_SETTINGS, startDate: START, prefs: { ...DEFAULT_PREFS, readingPrefs: [{ id: "r", when: "after", anchor: "fajr", at: 15, minutes: 30 } as ReadingPref] } };
  const routines = routinesFor("university", "weekend");
  const plan = buildPlan({ core, profile: DEFAULT_PROFILE, settings, routines, dateAssignments: {}, overrides: [] }, new Uint8Array(meta.total), 1, null, "t");
  const week = weekTimetable({ routines, prefs: settings.prefs, plan, times });

  it("covers Monday to Sunday in order, each with prayers, Sehri, Iftar and Quran slots", () => {
    expect(week.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    for (const d of week) {
      const labels = d.items.map((i) => i.label);
      for (const need of ["Fajr", "Asr", "Isha", "Sehri", "Iftar", "Taraweeh"]) expect(labels).toContain(need);
      expect(labels).toContain(d.weekday === 5 ? "Jumu'ah" : "Dhuhr");
      expect(d.items.some((i) => i.kind === "quran")).toBe(true);
      expect(weekdayOf(d.date)).toBe(d.weekday);
      const sorted = [...d.items].sort((a, b) => a.start - b.start);
      expect(d.items.map((i) => i.start)).toEqual(sorted.map((i) => i.start));
    }
  });
  it("puts no Quran slot on top of a prayer or a routine block", () => {
    for (const d of week) {
      const busy = d.items.filter((i) => i.kind === "prayer" || i.kind === "block");
      for (const q of d.items.filter((i) => i.kind === "quran")) {
        for (const b of busy) {
          if (b.label === "Nap") continue;
          expect(q.start < b.end && q.end > b.start, `${d.weekday} ${q.start}-${q.end} vs ${b.label}`).toBe(false);
        }
      }
    }
  });
  it("lists every one of the 30 days for the printable plan", () => {
    const rows = planRows(plan, meta);
    expect(rows).toHaveLength(30);
    expect(rows[0].reading).toMatch(/^Al-Faatiha/);
    expect(rows.every((r) => !/→/.test(r.reading))).toBe(true);
  });
});
