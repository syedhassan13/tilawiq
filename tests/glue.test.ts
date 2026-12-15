import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, juzRange } from "@/lib/engine";
import { applyOption, buildPlan, completedSet, computeReplan, behindAyahs, dayStatus, makeCore, type PlanContext } from "@/lib/planning";
import { currentStreak, longestStreak, juzCompletion } from "@/lib/streak";
import { paraRuku, paraRukuRange, rukusInPara } from "@/lib/describe";
import { buildICS } from "@/lib/ics";
import { routinesFor, meta, weights, START } from "./fixtures";
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from "@/lib/store";

const core = makeCore(meta, weights);
const ctx = (over: Partial<PlanContext["settings"]> = {}): PlanContext => ({
  core, profile: DEFAULT_PROFILE, settings: { ...DEFAULT_SETTINGS, startDate: START, ...over, prefs: DEFAULT_PREFS },
  routines: routinesFor("university", "weekend"), dateAssignments: {}, overrides: [],
});

describe("plan + progress glue", () => {
  const c = ctx({ mode: "tarjuma", granularity: "ruku" });
  const empty = new Uint8Array(meta.total);
  const plan = buildPlan(c, empty, 1, null, "Initial plan");

  it("builds a 30-day plan that covers the whole Quran", () => {
    expect(plan.days).toHaveLength(30);
    expect(plan.days.reduce((s, d) => s + d.ayahCount, 0)).toBe(6236);
    expect(plan.finishDay).toBeLessThanOrEqual(28);
  });

  it("detects being behind and re-plans from today without touching the past", () => {
    const logs = plan.days.slice(0, 5).map((d, i) => ({ id: "l" + i, at: "", date: d.date, from: d.from, to: d.to, source: "app" as const }));
    const done = completedSet(logs, meta.total);
    const today = 9; // days 6-8 missed
    expect(behindAyahs(plan, done, today)).toBeGreaterThan(0);
    expect(dayStatus(plan.days[5], done, today).status).toBe("missed");
    expect(dayStatus(plan.days[0], done, today).status).toBe("done");
    const rp = computeReplan(c, done, plan, today);
    expect(rp.behindMin).toBeGreaterThan(0);
    const rec = rp.options.find((o) => o.id === rp.recommended)!;
    const next = buildPlan(c, done, today, plan, "x");
    expect(next.days.slice(0, 8)).toEqual(plan.days.slice(0, 8)); // past untouched
    expect(next.days.reduce((s, d) => s + d.ayahCount, 0)).toBeGreaterThan(0);
    const accepted = applyOption(c,plan,rec,today);
    expect(behindAyahs(accepted,done,today)).toBe(0);
    expect(behindAyahs(accepted,done,today+1)).toBeGreaterThan(0);
    expect(rec.finishDay).toBeLessThanOrEqual(30);
  });
});

describe("streak with grace day", () => {
  const set = (...d: string[]) => new Set(d);
  it("counts consecutive days and ignores an unread today", () => {
    expect(currentStreak(set("2027-02-09", "2027-02-10"), "2027-02-11", "2027-02-08").streak).toBe(2);
  });
  it("forgives one missed day in a week but not two", () => {
    const one = currentStreak(set("2027-02-08", "2027-02-09", "2027-02-11", "2027-02-12"), "2027-02-12", "2027-02-08");
    expect(one.streak).toBe(4);
    expect(one.graceUsed).toBe(true);
    const two = currentStreak(set("2027-02-08", "2027-02-11", "2027-02-12"), "2027-02-12", "2027-02-08");
    expect(two.streak).toBe(2);
    expect(longestStreak(set("2027-02-08", "2027-02-09", "2027-02-11"), "2027-02-08", "2027-02-11")).toBeGreaterThanOrEqual(2);
  });
  it("juz completion", () => {
    const done = new Uint8Array(meta.total);
    const [a, b] = juzRange(meta, 1);
    for (let i = a; i <= b; i++) done[i] = 1;
    expect(juzCompletion(meta, done)[0]).toBe(1);
    expect(juzCompletion(meta, done)[1]).toBe(0);
  });
});

describe("para + ruku (physical Mushaf)", () => {
  it("numbers rukus within each para and the ranges tile every para exactly", () => {
    expect(paraRuku(meta, 0)).toBe(1);
    for (let j = 1; j <= 30; j++) {
      const [a, b] = juzRange(meta, j);
      let next = a;
      const n = rukusInPara(meta, j);
      for (let r = 1; r <= n; r++) {
        const [x, y] = paraRukuRange(meta, j, r);
        expect(x).toBe(next);
        expect(paraRuku(meta, x)).toBe(r);
        next = y + 1;
      }
      expect(next).toBe(b + 1);
    }
  });
});

describe("calendar export", () => {
  it("emits one VEVENT + VALARM per session with CRLF and folded lines", () => {
    const plan = buildPlan(ctx(), new Uint8Array(meta.total), 1, null, "x");
    const ics = buildICS({ plan, meta, fromDay: 1, leadMin: 10 });
    const sessions = plan.days.reduce((s, d) => s + d.sessions.length, 0);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(sessions);
    expect((ics.match(/BEGIN:VALARM/g) ?? []).length).toBe(sessions);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
