import { describe, expect, it } from "vitest";
import {
  COMFORTABLE, DEFAULT_PREFS, allocate, atomMinutes, buildWindows, feasibilitySuggestions, juzOf, juzRange, locate, pageOf, plan, replan,
  speedFromPageSeconds, sum, updateSpeed, type PlanInput, type PlanResult, type Granularity,
} from "@/lib/engine";
import { allAtoms, index, makeDays, meta, minutesFor, prayersFor, routinesFor, weights } from "./fixtures";

const base = (days: ReturnType<typeof makeDays>, mode: "recitation" | "tarjuma" | "tafsir" = "recitation", gran: Granularity = "page", speed = 1, atoms = allAtoms): PlanInput => ({
  index, atoms, minutes: minutesFor(mode, speed), days, granularity: gran, prefs: DEFAULT_PREFS,
});

/** Every ayah in `atoms` is scheduled exactly once and in order. */
function expectExactCoverage(r: PlanResult, atoms: number[]) {
  expect(r.scheduled).toBe(atoms.length);
  const seen: number[] = [];
  for (const d of r.days) {
    if (d.ayahCount === 0) continue;
    expect(d.from).toBeGreaterThanOrEqual(0);
    for (const a of atoms) if (a >= d.from && a <= d.to) seen.push(a);
  }
  expect(seen).toEqual(atoms);
}

describe("Quran data (bundled Tanzil)", () => {
  it("has 6236 ayahs, 114 surahs, 30 juz, 556 rukus and 604 pages", () => {
    expect(meta.total).toBe(6236);
    expect(meta.suras).toHaveLength(114);
    expect(meta.juzStart).toHaveLength(30);
    expect(meta.rukuStart).toHaveLength(556);
    expect(meta.pageStart).toHaveLength(604);
    expect(weights.letters).toHaveLength(6236);
  });
  it("locates ayahs, juz and pages", () => {
    expect(locate(meta, 0)).toEqual({ surah: 1, ayah: 1 });
    expect(locate(meta, 6235)).toEqual({ surah: 114, ayah: 6 });
    expect(juzOf(meta, 0)).toBe(1);
    expect(juzOf(meta, 6235)).toBe(30);
    expect(pageOf(meta, 6235)).toBe(604);
    const [a, b] = juzRange(meta, 30);
    expect(b).toBe(6235);
    expect(juzOf(meta, a)).toBe(30);
  });
  it("goal modes change reading time as the plan expects (tarjuma ~x1.8, tafsir ~x2.5)", () => {
    const rec = sum(minutesFor("recitation"));
    const tar = sum(minutesFor("tarjuma"));
    const taf = sum(minutesFor("tafsir"));
    expect(rec / 60).toBeGreaterThan(24);
    expect(rec / 60).toBeLessThan(27); // ~25 h for a medium reader
    expect(tar / rec).toBeGreaterThan(1.5);
    expect(tar / rec).toBeLessThan(2.1);
    expect(taf / rec).toBeGreaterThan(2.2);
    expect(taf / rec).toBeLessThan(3.0);
    // Urdu translation is wordier
    expect(sum(minutesFor("tarjuma", 1, "ur"))).toBeGreaterThan(tar);
  });
});

describe("prayer times (adhan, on device)", () => {
  it("Karachi method + Hanafi Asr give sane Karachi times in Ramadan 1448", () => {
    const p = prayersFor("2027-02-08");
    expect(p.fajr).toBeGreaterThan(5 * 60);
    expect(p.fajr).toBeLessThan(6 * 60 + 15);
    expect(p.maghrib).toBeGreaterThan(18 * 60);
    expect(p.maghrib).toBeLessThan(18 * 60 + 40);
    expect(p.asr).toBeGreaterThan(p.dhuhr);
    expect(p.isha).toBeGreaterThan(p.maghrib);
  });
});

describe("time model", () => {
  const days = makeDays(routinesFor("uni-work"));
  it("windows never overlap routine blocks or prayers and have quality in (0,1]", () => {
    const day = days[0];
    const p = prayersFor(day.date);
    const busy = [[p.dhuhr, p.dhuhr + 15], [p.asr, p.asr + 15], [p.maghrib, p.maghrib + 35], [9 * 60, 13 * 60], [14 * 60, 17 * 60 + 30], [p.fajr, p.fajr + 15]];
    for (const w of day.windows) {
      expect(w.quality).toBeGreaterThan(0);
      expect(w.quality).toBeLessThanOrEqual(1);
      expect(w.end - w.start).toBeGreaterThanOrEqual(DEFAULT_PREFS.minSession);
      for (const [s, e] of busy) expect(w.end <= s || w.start >= e).toBe(true);
    }
  });
  it("wrapping sleep (23:30-04:30) blocks the small hours", () => {
    const ws = buildWindows({ date: "2027-02-09", dayNo: 2, weekday: 2, prayers: prayersFor("2027-02-09"), blocks: routinesFor("job")[0].blocks }, DEFAULT_PREFS);
    for (const w of ws) expect(w.end <= 4 * 60 + 30 || w.start >= 4 * 60 + 30).toBe(true);
    expect(ws.some((w) => w.start < 4 * 60 + 30)).toBe(false);
  });
  it("after-Fajr window is the best quality one", () => {
    const f = days[2].windows.filter((w) => w.kind === "after_fajr");
    expect(f.length).toBeGreaterThan(0);
    expect(Math.max(...days[2].windows.map((w) => w.quality))).toBe(1);
  });
  it("Friday gets a longer Jumu'ah block than other days", () => {
    const fri = makeDays(routinesFor("weekend"), DEFAULT_PREFS, 2).find((d) => new Date(d.date + "T00:00:00Z").getUTCDay() === 5)!;
    const p = prayersFor(fri.date);
    for (const w of fri.windows) expect(w.end <= p.dhuhr || w.start >= p.dhuhr + 60).toBe(true);
  });
});

describe("allocation (water-filling)", () => {
  it("sums to the requirement, respects caps and keeps minDaily", () => {
    const caps = [100, 50, 0, 200, 5];
    const { targets, fits } = allocate(150, caps, 10);
    expect(fits).toBe(true);
    expect(sum(targets)).toBeCloseTo(150, 5);
    targets.forEach((t, i) => expect(t).toBeLessThanOrEqual(caps[i] + 1e-9));
    expect(targets[2]).toBe(0);
    expect(targets[4]).toBeGreaterThanOrEqual(4.9); // min(minDaily, cap)
  });
  it("exceeds caps proportionally (and says so) when there is not enough room", () => {
    const { targets, fits } = allocate(1000, [100, 100], 10);
    expect(fits).toBe(false);
    expect(targets[0]).toBeCloseTo(500, 5);
  });
});

describe("plan(): scenarios from the spec", () => {
  const scenarios: [string, string[], "recitation" | "tarjuma" | "tafsir"][] = [
    ["MWF-style student", ["university", "weekend"], "tarjuma"],
    ["9 to 6 office worker", ["job", "weekend"], "recitation"],
    ["business owner", ["business", "weekend"], "recitation"],
  ];
  for (const [name, ids, mode] of scenarios) {
    it(`${name}: all 6236 ayahs scheduled once, in order, finishing by day 28, within capacity`, () => {
      const days = makeDays(routinesFor(...ids));
      const r = plan(base(days, mode));
      expectExactCoverage(r, allAtoms);
      expect(r.status).not.toBe("infeasible");
      expect(r.finishDay).toBeLessThanOrEqual(28);
      expect(r.days.filter((d) => d.isBuffer).every((d) => d.ayahCount === 0)).toBe(true);
      for (const d of r.days) expect(d.overCapacity, `day ${d.dayNo}`).toBe(false);
    });
  }

  it("sessions sit inside free windows, never overlap, and tile the day's range", () => {
    const days = makeDays(routinesFor("university", "weekend"));
    const r = plan(base(days, "tarjuma"));
    r.days.forEach((d, i) => {
      let prevEnd = -1;
      let prevTo = d.from - 1;
      for (const s of d.sessions) {
        expect(days[i].windows.some((w) => s.start >= w.start && s.end <= w.end)).toBe(true);
        expect(s.start).toBeGreaterThanOrEqual(prevEnd);
        prevEnd = s.end;
        expect(s.from).toBe(prevTo + 1);
        prevTo = s.to;
      }
      if (d.ayahCount) expect(prevTo).toBe(d.to);
    });
  });

  it("snapping keeps every cumulative cut within ±10% of that day's target", () => {
    const days = makeDays(routinesFor("job", "weekend"));
    const r = plan(base(days));
    let cumT = 0;
    let cumA = 0;
    const scale = r.requiredMin / sum(r.days.map((d) => d.targetMin));
    r.days.forEach((d, i) => {
      cumT += d.targetMin * scale;
      cumA += d.minutes;
      if (i < r.days.length - 1 && d.targetMin > 0) expect(Math.abs(cumA - cumT)).toBeLessThanOrEqual(0.1 * d.targetMin + 1);
    });
  });

  it("ruku granularity ends most days on a ruku boundary; page granularity on a page boundary", () => {
    const days = makeDays(routinesFor("job", "weekend"));
    const ruku = plan(base(days, "recitation", "ruku"));
    const page = plan(base(days, "recitation", "page"));
    const endsOn = (r: PlanResult, flags: Uint8Array) => r.days.filter((d) => d.ayahCount && d.to < 6235).filter((d) => flags[d.to + 1] === 1).length;
    const active = (r: PlanResult) => r.days.filter((d) => d.ayahCount && d.to < 6235).length;
    expect(endsOn(ruku, index.isRukuStart) / active(ruku)).toBeGreaterThan(0.8);
    expect(endsOn(page, index.isPageStart) / active(page)).toBeGreaterThan(0.8);
    expectExactCoverage(ruku, allAtoms);
  });

  it("is fast (< 100 ms for 30 days)", () => {
    const days = makeDays(routinesFor("job", "weekend"));
    const t = performance.now();
    plan(base(days));
    expect(performance.now() - t).toBeLessThan(100);
  });
});

describe("feasibility", () => {
  const days = makeDays(routinesFor("uni-work", "weekend"));
  it("Tarjuma + Tafseer for a student who also works is infeasible, still schedules everything, and returns ranked suggestions", () => {
    const r = plan(base(days, "tafsir"));
    expect(r.status).toBe("infeasible");
    expect(r.load).toBeGreaterThan(1);
    expectExactCoverage(r, allAtoms);
    expect(r.days.some((d) => d.overCapacity)).toBe(true);
    const sug = feasibilitySuggestions({ index, weights, atoms: allAtoms, mode: "tafsir", lang: "en", speed: 1, days, prefs: DEFAULT_PREFS, granularity: "page" });
    expect(sug.length).toBeGreaterThan(1);
    expect(sug.some((s) => s.id === "lighter" || s.id === "hybrid")).toBe(true);
  });
  it("recitation-only is the realistic mode for the same person", () => {
    const r = plan(base(days, "recitation"));
    expect(r.status).not.toBe("infeasible");
  });
  it("no suggestions when comfortable", () => {
    const d2 = makeDays(routinesFor("weekend"));
    expect(feasibilitySuggestions({ index, weights, atoms: allAtoms, mode: "recitation", lang: "en", speed: 1, days: d2, prefs: DEFAULT_PREFS, granularity: "page" })).toEqual([]);
  });
});

describe("re-planning: still finishes by day 30", () => {
  const ids = ["job", "weekend"];
  const all = makeDays(routinesFor(...ids));
  const p0 = plan(base(all, "recitation"));
  const original = p0.days;

  function scenario(missedFromDay: number, today: number, mode: "recitation" | "tarjuma" = "recitation") {
    // user completed everything up to the end of day (missedFromDay-1) and nothing since
    const doneUntil = original[missedFromDay - 2]?.to ?? -1;
    const atoms = allAtoms.filter((a) => a > doneUntil);
    const remDays = all.slice(today - 1);
    return replan({
      index, weights, atoms, mode, lang: "en", speed: 1, days: remDays,
      originalTargets: original.slice(today - 1).map((d) => d.targetMin),
      granularity: "page", prefs: DEFAULT_PREFS,
    }).options.map((o) => ({ o, atoms }));
  }

  it("two missed days: recommended option stays within +25%/day and covers all remaining ayahs by day 30", () => {
    const rp = replan({
      index, weights, atoms: allAtoms.filter((a) => a > (original[3].to)), mode: "recitation", lang: "en", speed: 1,
      days: all.slice(6), originalTargets: original.slice(6).map((d) => d.targetMin), granularity: "page", prefs: DEFAULT_PREFS,
    });
    expect(rp.behindMin).toBeGreaterThan(0);
    expect(rp.options.length).toBeGreaterThanOrEqual(2);
    const rec = rp.options.find((o) => o.id === rp.recommended)!;
    expect(rec.needsAcceptance).toBe(false);
    expect(rec.maxIncrease).toBeLessThanOrEqual(0.25 + 0.01);
    for (const o of rp.options) {
      expect(o.finishDay).toBeLessThanOrEqual(30);
      expect(o.plan.scheduled).toBe(allAtoms.filter((a) => a > original[3].to).length);
    }
  });

  it("offers a buffer-day option that finishes on day 30 when spread would otherwise finish on day 28", () => {
    const rp = replan({
      index, weights, atoms: allAtoms.filter((a) => a > original[9].to + 4000 * 0), mode: "recitation", lang: "en", speed: 1,
      days: all.slice(12), originalTargets: original.slice(12).map((d) => d.targetMin), granularity: "page", prefs: DEFAULT_PREFS,
    });
    const buf = rp.options.find((o) => o.id === "use_buffer");
    expect(buf).toBeTruthy();
    expect(buf!.finishDay).toBe(30);
  });

  it("a big backlog (10 days missed) is flagged as needing acceptance rather than silently exceeding +25%", () => {
    const rp = replan({
      index, weights, atoms: allAtoms.filter((a) => a > original[2].to), mode: "recitation", lang: "en", speed: 1,
      days: all.slice(12), originalTargets: original.slice(12).map((d) => d.targetMin), granularity: "page", prefs: DEFAULT_PREFS,
    });
    expect(rp.options.every((o) => o.finishDay <= 30)).toBe(true);
    expect(rp.options.some((o) => o.needsAcceptance)).toBe(true);
  });

  it("a Tarjuma plan that is 8 days behind offers a lighter-mode hybrid that fits", () => {
    const days = makeDays(routinesFor("university", "weekend"));
    const p = plan(base(days, "tarjuma"));
    const rp = replan({
      index, weights, atoms: allAtoms.filter((a) => a > p.days[5].to), mode: "tarjuma", lang: "en", speed: 1,
      days: days.slice(14), originalTargets: p.days.slice(14).map((d) => d.targetMin), granularity: "page", prefs: DEFAULT_PREFS,
    });
    expect(rp.options.every((o) => o.finishDay <= 30)).toBe(true);
    const lm = rp.options.find((o) => o.id === "lighter_mode");
    expect(lm).toBeTruthy();
    expect(lm!.plan.load).toBeLessThanOrEqual(COMFORTABLE + 0.01);
    expect(lm!.plan.status).toBe("comfortable");
  });

  it("re-planning from a non-contiguous completed set (Mushaf marked Para 5 early) covers exactly what is left", () => {
    const [a5, b5] = juzRange(meta, 5);
    const atoms = allAtoms.filter((a) => a > original[1].to && !(a >= a5 && a <= b5));
    const rp = replan({
      index, weights, atoms, mode: "recitation", lang: "en", speed: 1, days: all.slice(3),
      originalTargets: original.slice(3).map((d) => d.targetMin), granularity: "ruku", prefs: DEFAULT_PREFS,
    });
    const spread = rp.options.find((o) => o.id === "spread")!;
    expect(spread.plan.scheduled).toBe(atoms.length);
    expect(spread.finishDay).toBeLessThanOrEqual(30);
  });

  it("scenario helper compiles (guards against dead code)", () => {
    expect(scenario(3, 5).length).toBeGreaterThan(0);
  });
});

describe("reading speed", () => {
  it("EWMA moves toward observed speed and is clamped to [0.5, 2]", () => {
    expect(updateSpeed(1, 30, 45)).toBeCloseTo(1.15, 5);
    expect(updateSpeed(1.9, 10, 100)).toBe(2);
    expect(updateSpeed(0.6, 100, 1)).toBeGreaterThanOrEqual(0.5);
    expect(updateSpeed(1, 0, 10)).toBe(1);
  });
  it("page timer calibration", () => {
    expect(speedFromPageSeconds(150)).toBeCloseTo(1, 5);
    expect(speedFromPageSeconds(60)).toBe(0.5); // clamped
  });
  it("a slower reader makes the same plan heavier", () => {
    const days = makeDays(routinesFor("job", "weekend"));
    const fast = plan(base(days, "recitation", "page", 0.75));
    const slow = plan(base(days, "recitation", "page", 1.4));
    expect(slow.load).toBeGreaterThan(fast.load * 1.5);
    expect(COMFORTABLE).toBe(0.85);
    expect(sum(atomMinutes(index, weights, "recitation", "en", 1.4))).toBeGreaterThan(sum(atomMinutes(index, weights, "recitation", "en", 1)));
  });
});
