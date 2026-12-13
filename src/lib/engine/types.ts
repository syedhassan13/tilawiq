// Shared types for the deterministic Tilawiq engine. Pure data: no I/O, no React, no clocks.

export type Mode = "recitation" | "tarjuma" | "tafsir";
export type Granularity = "page" | "ruku";
export type Lang = "en" | "ur";
export type SlotKind = "after_fajr" | "before_iftar" | "after_taraweeh" | "gap" | "night" | "preferred";

/** Moments of the day a reading time can be tied to. */
export type AnchorName = "sehri" | "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha" | "taraweeh";

/**
 * A time the person says is best for them to read. `exact`: starts at clock minute `at`. `before` / `after`: ends / starts
 * `at` minutes before / after the anchor (`sehri` = start of the pre-dawn meal, `taraweeh` = end of Taraweeh).
 * It always lasts `minutes`. The planner fills these slots first.
 */
export interface ReadingPref {
  id: string;
  when: "exact" | "before" | "after";
  anchor?: AnchorName;
  at: number;
  minutes: number;
}

export type BlockType = "sleep" | "work" | "uni" | "commute" | "meal" | "family" | "business" | "busy" | "custom";

/** A busy block. Minutes since local midnight. `end < start` means it wraps past midnight (e.g. sleep 23:00 -> 04:00). */
export interface TimeBlock {
  id: string;
  type: BlockType;
  label?: string;
  start: number;
  end: number;
}

export interface Routine {
  id: string;
  name: string;
  color: string;
  /** Weekdays this routine applies to, 0 = Sunday ... 6 = Saturday (same as Date.getUTCDay). */
  days: number[];
  blocks: TimeBlock[];
}

export interface PrayerMinutes {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export interface Prefs {
  /** Minutes a prayer occupies. */
  prayerBuffer: number;
  /** Sehri meal ends at Fajr and starts this many minutes earlier. */
  sehriLead: number;
  /** Time after Maghrib set aside for breaking the fast. */
  iftarBuffer: number;
  taraweeh: boolean;
  /** Taraweeh begins this many minutes after Isha *adhan*. */
  taraweehOffset: number;
  taraweehDuration: number;
  minSession: number;
  maxSession: number;
  maxSessionsPerDay: number;
  /** Real-life friction multiplier on usable minutes (0..1). */
  focus: number;
  /** Fraction of free time the person is willing to give to the Quran (the rest is meals, family, rest). */
  share: number;
  /** Minimum reading minutes planned on any day that has capacity (keeps streaks alive). */
  minDaily: number;
  preferredSlots: SlotKind[];
  /** Reading times the person chose (exact or relative to a prayer). Optional for older saved plans. */
  readingPrefs?: ReadingPref[];
  /** Friday: Jumu'ah replaces Dhuhr and takes longer. */
  jumuahMinutes: number;
}

export const DEFAULT_PREFS: Prefs = {
  prayerBuffer: 15,
  sehriLead: 40,
  iftarBuffer: 35,
  taraweeh: true,
  taraweehOffset: 20,
  taraweehDuration: 75,
  minSession: 10,
  maxSession: 45,
  maxSessionsPerDay: 5,
  focus: 0.8,
  share: 0.4,
  minDaily: 10,
  preferredSlots: ["after_fajr", "before_iftar"],
  readingPrefs: [],
  jumuahMinutes: 60,
};

export interface Window {
  start: number;
  end: number;
  quality: number;
  kind: SlotKind;
}

export interface DayInput {
  /** ISO date yyyy-mm-dd */
  date: string;
  dayNo: number;
  weekday: number;
  prayers: PrayerMinutes;
  /** Busy blocks that apply on this date (from the routine assigned to it, plus any one-off overrides). */
  blocks: TimeBlock[];
}

export interface DayCapacity {
  date: string;
  dayNo: number;
  windows: Window[];
  /** Usable reading minutes: sum(window length * quality * focus). */
  capacity: number;
  /** Reserved slack day: not used unless needed. */
  isBuffer: boolean;
}

// ---------------------------------------------------------------- Quran data (shape of public/quran/*.json)
export interface SuraMeta {
  i: number;
  ayas: number;
  start: number;
  name: string;
  tname: string;
  ename: string;
  type: string;
  rukus: number;
}
export interface QuranMeta {
  suras: SuraMeta[];
  juzStart: number[];
  rukuStart: number[];
  pageStart: number[];
  sajda: number[];
  bismillah: string;
  bismillahWords: number;
  total: number;
}
export interface QuranWeights {
  letters: number[];
  en: number[];
  ur: number[];
  tafsir: number[];
}

// ---------------------------------------------------------------- Planner IO
export interface PlannedSession {
  /** Clock minutes since midnight. */
  start: number;
  end: number;
  kind: SlotKind;
  quality: number;
  /** Reading minutes delivered (clock length * quality * focus). */
  readingMin: number;
  /** Global ayah indexes, inclusive. -1 when empty. */
  from: number;
  to: number;
}

export interface PlannedDay {
  dayNo: number;
  date: string;
  isBuffer: boolean;
  /** Global ayah index range for the day, inclusive; -1 when nothing is scheduled. */
  from: number;
  to: number;
  ayahCount: number;
  targetMin: number;
  /** Minutes of reading the assigned ayahs really need at the planned speed. */
  minutes: number;
  capacity: number;
  overCapacity: boolean;
  sessions: PlannedSession[];
}

export type LoadStatus = "comfortable" | "tight" | "infeasible";

export interface PlanResult {
  days: PlannedDay[];
  requiredMin: number;
  capacityMin: number;
  load: number;
  status: LoadStatus;
  /** Buffer days were needed to fit everything. */
  usedBufferDays: boolean;
  /** Dayno of the last day with any reading. */
  finishDay: number;
  /** Ayahs scheduled; must equal the number of atoms given. */
  scheduled: number;
  explanation: string[];
}
