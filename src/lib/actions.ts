"use client";
import { addDays, atomMinutes, updateSpeed, type CatchUpOption, type Routine } from "./engine";
import type { Profile, ProgressLog, Settings, StoredPlan } from "./app-types";
import { appToday, localISO, useStore, DEFAULT_PROFILE, DEFAULT_SETTINGS } from "./store";
import { getCore } from "./quran-client";
import { achievements, currentStreak, type Achievement } from "./streak";
import { applyOption, behindAyahs, buildPlan, completedSet, computeReplan, dayNoFor, prayersFn, type PlanContext } from "./planning";
import { ROUTINE_TEMPLATES, uid } from "./routines";

export function getCtx(): PlanContext {
  const s = useStore.getState();
  return { core: getCore(), profile: s.profile, settings: s.settings, routines: s.routines, dateAssignments: s.dateAssignments, overrides: s.overrides };
}
export const getDone = () => completedSet(useStore.getState().logs, getCore().meta.total);
export const getToday = () => appToday(useStore.getState().dayOffset);
export function getDayNo(): number {
  const s = useStore.getState();
  return dayNoFor(s.settings.startDate, getToday());
}
const clampDay = (n: number) => Math.max(1, Math.min(30, n));

export function rebuildPlan(reason = "Plan updated") {
  const s = useStore.getState();
  const from = s.plan ? clampDay(getDayNo()) : 1;
  const plan = buildPlan(getCtx(), getDone(), from, s.plan, reason);
  useStore.getState().set({ plan });
  return plan;
}

export function finishOnboarding(input: { profile: Partial<Profile>; settings: Partial<Settings>; routines: Routine[] }) {
  const s = useStore.getState();
  const profile = { ...s.profile, ...input.profile };
  const settings = { ...s.settings, ...input.settings, prefs: { ...s.settings.prefs, ...(input.settings.prefs ?? {}) } };
  useStore.getState().set({ profile, settings, routines: input.routines, plan: null, logs: [], earned: {}, onboarded: true, isDemo: false, dayOffset: 0, dateAssignments: {}, overrides: [], cameBack: false });
  return rebuildPlan("Initial plan");
}

export interface LogResult {
  newBadges: Achievement[];
  caughtUp: boolean;
}

export function confirmPlanCredit() {
  const n = getDayNo();
  return (n >= 1 && n <= 30) || window.confirm(n < 1 ? "Your plan has not started. Count this reading toward it early?" : "This plan has ended. Add this reading to its history?");
}

export function logRange(from: number, to: number, source: "app" | "mushaf", minutes?: number): LogResult {
  const st = useStore.getState();
  const core = getCore();
  const a = Math.min(from, to);
  const b = Math.max(from, to);
  const log: ProgressLog = { id: uid("log"), at: new Date().toISOString(), date: getToday(), from: a, to: b, minutes, source };
  const patch: Partial<typeof st> = { logs: [...st.logs, log] };
  if (source === "app" && minutes && minutes > 0.3) {
    const mins = atomMinutes(core.index, core.weights, st.settings.mode, st.profile.transLang, st.settings.speed);
    let est = 0;
    for (let i = a; i <= b; i++) est += mins[i];
    // ignore absurd timers (idle tab): only adapt when the observed time is within 0.25x-4x of the estimate
    if (est > 1 && minutes / est > 0.25 && minutes / est < 4) patch.settings = { ...st.settings, speed: updateSpeed(st.settings.speed, est, minutes) };
  }
  st.set(patch);
  return afterLog();
}

export function undoLog(id: string) {
  const st = useStore.getState();
  st.set({ logs: st.logs.filter((l) => l.id !== id) });
}

function fajrReadCount(): number {
  const st = useStore.getState();
  const pf = prayersFn(st.profile);
  const days = new Set<string>();
  for (const l of st.logs) {
    const d = new Date(l.at);
    const mins = d.getHours() * 60 + d.getMinutes();
    const p = pf(l.date);
    if (mins >= p.fajr && mins <= p.fajr + 150) days.add(l.date);
  }
  return days.size;
}

export function getAchievements(): Achievement[] {
  const st = useStore.getState();
  const core = getCore();
  return achievements({
    meta: core.meta,
    done: getDone(),
    logs: st.logs,
    plan: st.plan,
    todayNo: getDayNo(),
    startDate: st.settings.startDate,
    todayISO: getToday(),
    fajrReads: fajrReadCount(),
    cameBack: st.cameBack,
  });
}

function afterLog(): LogResult {
  const st = useStore.getState();
  let caughtUp = false;
  if (st.plan && !st.cameBack && st.plan.history.some((h) => h.reason.startsWith("Catch-up")) && behindAyahs(st.plan, getDone(), getDayNo()) === 0) {
    st.set({ cameBack: true });
    caughtUp = true;
  }
  const list = getAchievements();
  const earned = { ...useStore.getState().earned };
  const newBadges: Achievement[] = [];
  for (const a of list) {
    if (a.earned && !earned[a.code]) {
      earned[a.code] = getToday();
      newBadges.push(a);
    }
  }
  if (newBadges.length) useStore.getState().set({ earned });
  return { newBadges, caughtUp };
}

export function currentStreakInfo() {
  const st = useStore.getState();
  return currentStreak(new Set(st.logs.map((l) => l.date)), getToday(), st.settings.startDate);
}

// ------------------------------------------------------------------ re-planning
export function replanOptions() {
  const st = useStore.getState();
  if (!st.plan) return null;
  return computeReplan(getCtx(), getDone(), st.plan, clampDay(getDayNo()));
}
export function acceptOption(opt: CatchUpOption) {
  const st = useStore.getState();
  if (!st.plan) return;
  const plan: StoredPlan = applyOption(getCtx(), st.plan, opt, clampDay(getDayNo()));
  st.set({ plan });
}

/** "Life happens": a busy interval on a date (e.g. a wedding) - capacity shrinks and the options are recomputed. */
export function addBusy(date: string, busyFrom: number, busyTo: number, note?: string) {
  const st = useStore.getState();
  st.set({ overrides: [...st.overrides, { date, busyFrom, busyTo, note }] });
}
export function removeBusy(date: string, busyFrom: number) {
  const st = useStore.getState();
  st.set({ overrides: st.overrides.filter((o) => !(o.date === date && o.busyFrom === busyFrom)) });
}

export function advanceDay(n = 1) {
  const st = useStore.getState();
  st.set({ dayOffset: st.dayOffset + n });
}

// ------------------------------------------------------------------ demo account
export function loadDemo() {
  const core = getCore();
  const today = localISO();
  const startDate = addDays(today, -11); // today is Ramadan day 12
  const routines = ["university", "weekend"].map((id) => {
    const r = ROUTINE_TEMPLATES.find((t) => t.id === id)!.build();
    return { ...r, id: `demo-${id}` };
  });
  const profile: Profile = { ...DEFAULT_PROFILE, name: "Ayesha (demo)", cityId: "karachi", transLang: "ur", uiLang: "en" };
  const settings: Settings = { ...DEFAULT_SETTINGS, startDate, mode: "tarjuma", granularity: "ruku", speed: 1 };
  useStore.getState().set({ profile, settings, routines, dateAssignments: {}, overrides: [], plan: null, logs: [], earned: {}, cameBack: false, dayOffset: 0, onboarded: true, isDemo: true, reminders: { enabled: false, leadMin: 10 } });
  const plan = buildPlan({ core, profile, settings, routines, dateAssignments: {}, overrides: [] }, new Uint8Array(core.meta.total), 1, null, "Initial plan");
  // simulate 9 faithful days, a half day and one missed day so the catch-up flow is demo-ready
  const pf = prayersFn(profile);
  const logs: ProgressLog[] = [];
  plan.days.slice(0, 10).forEach((d, i) => {
    if (d.ayahCount === 0) return;
    const half = i === 9 ? Math.floor((d.to - d.from) / 2) : d.to - d.from;
    const p = pf(d.date);
    const [y, m, dd] = d.date.split("-").map(Number);
    const mk = (min: number) => new Date(y, m - 1, dd, Math.floor(min / 60), min % 60).toISOString();
    const mid = d.from + Math.floor(half / 2);
    logs.push({ id: uid("log"), at: mk(p.fajr + 30), date: d.date, from: d.from, to: mid, minutes: undefined, source: "app" });
    logs.push({ id: uid("log"), at: mk(p.asr + 40), date: d.date, from: mid + 1, to: d.from + half, source: i % 4 === 3 ? "mushaf" : "app" });
  });
  useStore.getState().set({ plan, logs });
  const list = getAchievements();
  const earned: Record<string, string> = {};
  for (const a of list) if (a.earned) earned[a.code] = today;
  useStore.getState().set({ earned });
}

export function signOutLocal() {
  useStore.getState().reset();
}
