"use client";
import { useMemo } from "react";
import { appToday, useStore } from "./store";
import { useCore } from "./quran-client";
import { completedSet, dayNoFor, behindAyahs, behindPagesExact } from "./planning";
import { currentStreak } from "./streak";

/** Derived app state used by every screen: today's day number, completed-ayah flags, streak, how far behind. */
export function useApp() {
  const core = useCore();
  const plan = useStore((s) => s.plan);
  const logs = useStore((s) => s.logs);
  const settings = useStore((s) => s.settings);
  const profile = useStore((s) => s.profile);
  const dayOffset = useStore((s) => s.dayOffset);
  const isDemo = useStore((s) => s.isDemo);
  const todayISO = appToday(dayOffset);
  const todayNo = dayNoFor(settings.startDate, todayISO);
  const dayIdx = Math.max(1, Math.min(30, todayNo));
  const done = useMemo(() => (core ? completedSet(logs, core.meta.total) : null), [core, logs]);
  const doneCount = useMemo(() => (done ? done.reduce((a, b) => a + b, 0) : 0), [done]);
  const behind = useMemo(() => (plan && done ? behindAyahs(plan, done, dayIdx) : 0), [plan, done, dayIdx]);
  const behindPages = useMemo(() => (core && plan && done ? behindPagesExact(core.meta, plan, done, dayIdx) : 0), [core, plan, done, dayIdx]);
  const streak = useMemo(() => currentStreak(new Set(logs.map((l) => l.date)), todayISO, settings.startDate), [logs, todayISO, settings.startDate]);
  const today = todayNo >= 1 && todayNo <= 30 ? plan?.days[todayNo - 1] ?? null : null;
  return { core, plan, logs, settings, profile, todayISO, todayNo, dayIdx, done, doneCount, behind, behindPages, streak, today, isDemo, started: todayNo >= 1, finished: todayNo > 30 };
}
