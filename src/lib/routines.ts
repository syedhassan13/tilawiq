import type { BlockType, Routine, TimeBlock } from "./engine/types";

const h = (hh: number, mm = 0) => hh * 60 + mm;
let n = 0;
const blk = (type: BlockType, start: number, end: number, label?: string): TimeBlock => ({ id: `b${++n}`, type, start, end, label });

export const BLOCK_META: Record<BlockType, { label: string; color: string }> = {
  sleep: { label: "Sleep", color: "#5B6BA8" },
  work: { label: "Work", color: "#C97B4A" },
  uni: { label: "Class", color: "#4A9C8C" },
  commute: { label: "Commute", color: "#8A8F98" },
  meal: { label: "Meal", color: "#B5A04A" },
  family: { label: "Family", color: "#B0658C" },
  business: { label: "Business", color: "#C9604A" },
  custom: { label: "Busy", color: "#7A7A9D" },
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
      make(`r-university-${Date.now().toString(36)}`, "University", "#4A9C8C", WEEKDAYS, [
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
      make(`r-job-${Date.now().toString(36)}`, "Job (9 to 6)", "#C97B4A", WEEKDAYS, [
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
      make(`r-uniwork-${Date.now().toString(36)}`, "University + Work", "#B0658C", WEEKDAYS, [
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
      make(`r-business-${Date.now().toString(36)}`, "Business", "#C9604A", [1, 2, 3, 4, 6], [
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
      make(`r-weekend-${Date.now().toString(36)}`, "Weekend", "#8B7FD0", WEEKEND, [
        blk("sleep", h(23, 30), h(4, 30)),
        blk("sleep", h(7, 30), h(9), "Late nap"),
        blk("family", h(13), h(15), "Family lunch"),
      ]),
  },
];

export const templateById = (id: string) => ROUTINE_TEMPLATES.find((t) => t.id === id)!;

export const uid = (p = "id") => `${p}-${Math.random().toString(36).slice(2, 9)}`;
