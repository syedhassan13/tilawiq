import type { BlockType, Routine, TimeBlock } from "./engine/types";

const h = (hh: number, mm = 0) => hh * 60 + mm;
let n = 0;
const blk = (type: BlockType, start: number, end: number, label?: string): TimeBlock => ({ id: `b${++n}`, type, start, end, label });

export const BLOCK_META: Record<BlockType, { label: string; color: string; hint: string }> = {
  sleep: { label: "Sleep", color: "var(--lapis-deep)", hint: "e.g. Night sleep, nap" },
  work: { label: "Work", color: "var(--lapis)", hint: "e.g. Office, shift" },
  uni: { label: "Class", color: "var(--lapis-soft)", hint: "e.g. Classes, tuition" },
  commute: { label: "Commute", color: "var(--locked)", hint: "e.g. Bus, drive" },
  meal: { label: "Meal", color: "var(--gold-wash)", hint: "e.g. Lunch, dinner" },
  family: { label: "Family", color: "var(--gold-line)", hint: "e.g. Family time, visiting" },
  business: { label: "Business", color: "var(--gold)", hint: "e.g. Shop open" },
  busy: { label: "Busy", color: "var(--ink-muted)", hint: "e.g. Errands, meeting" },
  custom: { label: "Custom", color: "var(--vermillion)", hint: "Name it, e.g. Gym, Quran class" },
};

const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [0, 6];

export interface RoutineTemplate {
  id: string;
  name: string;
  blurb: string;
  build: () => Routine;
}

const make = (id: string, name: string, color: string, days: number[], blocks: TimeBlock[]): Routine => ({ id, name, color, days, blocks });

export const ROUTINE_TEMPLATES: RoutineTemplate[] = [
  {
    id: "university",
    name: "University",
    blurb: "Classes in the morning, free afternoons.",
    build: () =>
      make(`r-university-${Date.now().toString(36)}`, "University", "var(--lapis-soft)", WEEKDAYS, [
        blk("sleep", h(23, 30), h(4, 30)),
        blk("sleep", h(7, 30), h(8, 15), "Nap"),
        blk("commute", h(8, 15), h(9)),
        blk("uni", h(9), h(13), "Classes"),
        blk("commute", h(13), h(13, 45)),
      ]),
  },
  {
    id: "job",
    name: "Job (9 to 6)",
    blurb: "Office hours with a commute.",
    build: () =>
      make(`r-job-${Date.now().toString(36)}`, "Job (9 to 6)", "var(--lapis)", WEEKDAYS, [
        blk("sleep", h(23, 30), h(4, 30)),
        blk("commute", h(8), h(9)),
        blk("work", h(9), h(17), "Office"),
        blk("commute", h(17), h(17, 45)),
      ]),
  },
  {
    id: "uni-work",
    name: "University + Work",
    blurb: "Classes, then a shift. The tightest day.",
    build: () =>
      make(`r-uniwork-${Date.now().toString(36)}`, "University + Work", "var(--gold-line)", WEEKDAYS, [
        blk("sleep", h(23, 59), h(4, 30)),
        blk("commute", h(8, 15), h(9)),
        blk("uni", h(9), h(13), "Classes"),
        blk("commute", h(13), h(13, 45)),
        blk("work", h(14), h(17, 30), "Part-time shift"),
      ]),
  },
  {
    id: "business",
    name: "Business",
    blurb: "Long shop/office hours with a break.",
    build: () =>
      make(`r-business-${Date.now().toString(36)}`, "Business", "var(--gold)", [1, 2, 3, 4, 6], [
        blk("sleep", h(23, 45), h(4, 30)),
        blk("business", h(10), h(14, 30), "Open"),
        blk("business", h(15, 30), h(17), "Open"),
      ]),
  },
  {
    id: "weekend",
    name: "Weekend / free day",
    blurb: "Lighter day: family time only.",
    build: () =>
      make(`r-weekend-${Date.now().toString(36)}`, "Weekend", "var(--gold-text)", WEEKEND, [
        blk("sleep", h(23, 30), h(4, 30)),
        blk("sleep", h(7, 30), h(9), "Late nap"),
        blk("family", h(13), h(15), "Family lunch"),
      ]),
  },
];

export const templateById = (id: string) => ROUTINE_TEMPLATES.find((t) => t.id === id)!;

export const uid = (p = "id") => `${p}-${Math.random().toString(36).slice(2, 9)}`;
