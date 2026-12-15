"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { DEFAULT_PREFS, addDays, type Routine } from "./engine";
import type { DayOverride } from "./engine/calendar";
import type { Profile, ProgressLog, Settings, StoredPlan } from "./app-types";

export const DEFAULT_PROFILE: Profile = {
  name: "",
  cityId: "karachi",
  uiLang: "en",
  transLang: "en",
  method: "Karachi",
  madhab: "Hanafi",
  adjust: {},
  mushaf: "madani",
  tafsirId: "en-tafsir-al-mukhtasar",
  showTranslation: true,
  arabicSize: 30,
  tier: "free",
};

/** Expected start of Ramadan 1448 AH (UAE astronomers' forecast). Pakistan may start a day later - the user confirms Day 1. */
export const DEFAULT_RAMADAN_START = "2027-02-08";

export const DEFAULT_SETTINGS: Settings = {
  startDate: DEFAULT_RAMADAN_START,
  mode: "recitation",
  granularity: "page",
  bufferDays: 2,
  speed: 1,
  prefs: DEFAULT_PREFS,
};

export interface AppState {
  hydrated: boolean;
  onboarded: boolean;
  isDemo: boolean;
  syncedLogs: string[];
  profile: Profile;
  settings: Settings;
  routines: Routine[];
  dateAssignments: Record<string, string>;
  overrides: DayOverride[];
  plan: StoredPlan | null;
  logs: ProgressLog[];
  earned: Record<string, string>;
  cameBack: boolean;
  /** Days added to the real clock - lets judges "time travel" in the demo. */
  dayOffset: number;
  reminders: { enabled: boolean; leadMin: number };
  set: (patch: Partial<AppState>) => void;
  reset: () => void;
}

const initial = (): Omit<AppState, "set" | "reset" | "hydrated"> => ({
  onboarded: false,
  isDemo: false,
  syncedLogs: [],
  profile: DEFAULT_PROFILE,
  settings: DEFAULT_SETTINGS,
  routines: [],
  dateAssignments: {},
  overrides: [],
  plan: null,
  logs: [],
  earned: {},
  cameBack: false,
  dayOffset: 0,
  reminders: { enabled: false, leadMin: 10 },
});

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      hydrated: false,
      ...initial(),
      set: (patch) => set(patch),
      reset: () => {
        if (typeof window !== "undefined" && sessionStorage.getItem("tilawiq-state-v1-demo")) {
          sessionStorage.removeItem("tilawiq-state-v1-demo");
          window.location.replace("/");
          return;
        }
        set({ ...initial() });
      },
    }),
    {
      name: "tilawiq-state-v1",
      storage: createJSONStorage(() => ({
        getItem: key => sessionStorage.getItem(key + "-demo") ?? localStorage.getItem(key),
        setItem: (key, value) => {
          if (JSON.parse(value).state.isDemo) sessionStorage.setItem(key + "-demo", value);
          else {
            sessionStorage.removeItem(key + "-demo");
            localStorage.setItem(key, value);
          }
        },
        removeItem: key => localStorage.removeItem(key),
      })),
      skipHydration: true,
      partialize: (s) => {
        const { hydrated, set, reset, ...rest } = s;
        void hydrated;
        void set;
        void reset;
        return rest;
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...p,
          profile: { ...DEFAULT_PROFILE, ...(p.profile ?? {}) },
          settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}), prefs: { ...DEFAULT_PREFS, ...(p.settings?.prefs ?? {}) } },
        };
      },
    },
  ),
);

export function localISO(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** "Today" in the app, including any demo time-travel offset. */
export const appToday = (offset: number) => addDays(localISO(), offset);
export const nowMinutes = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
