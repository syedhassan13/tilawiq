"use client";
import { useMemo } from "react";
import { useStore } from "./store";
import { cityOf } from "./prayer";
import type { TimesCtx } from "./timetable";

/** Where prayer times come from for the saved profile (city, method, Asr, manual adjustments, Day 1). */
export function useTimesCtx(): TimesCtx {
  const profile = useStore((s) => s.profile);
  const startDate = useStore((s) => s.settings.startDate);
  return useMemo(() => ({ city: cityOf(profile), method: profile.method, madhab: profile.madhab, adjust: profile.adjust, startDate }), [profile, startDate]);
}
