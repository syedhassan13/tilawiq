import type { Granularity, Mode, PlannedDay, Prefs, Routine, LoadStatus } from "./engine/types";
import type { DayOverride } from "./engine/calendar";
import type { CalcMethod, City, MadhabId, PrayerAdjust } from "./prayer";

export type UiLang = "en" | "ur";
export type Mushaf = "madani" | "indopak";

export interface Profile {
  name: string;
  cityId: string;
  /** City picked from the world list (older saves only have cityId). */
  city?: City | null;
  /** UI language (Urdu is RTL). */
  uiLang: UiLang;
  /** Translation language used by the reader and for time estimates. */
  transLang: UiLang;
  method: CalcMethod;
  madhab: MadhabId;
  adjust: PrayerAdjust;
  mushaf: Mushaf;
  tafsirId: string;
  showTranslation: boolean;
  arabicSize: number;
  tier: "free" | "premium";
}

export interface Settings {
  startDate: string;
  mode: Mode;
  granularity: Granularity;
  bufferDays: number;
  /** Reading-speed factor (1 = medium reader). Adapts with use. */
  speed: number;
  prefs: Prefs;
}

export interface ProgressLog {
  id: string;
  /** ISO timestamp the log was made. */
  at: string;
  /** Local calendar date (yyyy-mm-dd). */
  date: string;
  /** Global ayah indexes, inclusive. */
  from: number;
  to: number;
  minutes?: number;
  source: "app" | "mushaf";
}

export interface StoredPlan {
  version: number;
  createdAt: string;
  mode: Mode;
  granularity: Granularity;
  speed: number;
  days: PlannedDay[];
  load: number;
  status: LoadStatus;
  usedBufferDays: boolean;
  finishDay: number;
  requiredMin: number;
  capacityMin: number;
  explanation: string[];
  history: { version: number; at: string; reason: string }[];
}

export interface DataSnapshot {
  routines: Routine[];
  dateAssignments: Record<string, string>;
  overrides: DayOverride[];
}
