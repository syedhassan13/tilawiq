import { describe, expect, it } from "vitest";
import { heuristicParse } from "@/lib/ai/heuristic";
import { RoutineParseSchema } from "@/lib/ai/schema";

const flat = (t: string) => heuristicParse(t).routines.flatMap((r) => r.blocks.map((b) => `${b.type}${b.label ? ":" + b.label : ""} ${b.start}-${b.end}`));
const ROUT = (t: string) => heuristicParse(t).routines.map((r) => `${r.days.join("")}|${r.blocks.map((b) => `${b.type}${b.label ? ":" + b.label : ""} ${b.start}-${b.end}`).join(";")}`);

describe("story-style routines (events in the order written)", () => {
  it("the user's example: sleep at 12, woke at 4 30, tahajud, sehri at 5, fajr at 5 40", () => {
    const t = "I sleep at 12 than woke at 4 30 than pray tahajud than at 5 I eat sheri at 5 40 praya faajr";
    const b = flat(t);
    expect(b).toContain("sleep 00:00-04:30");
    expect(b).toContain("custom:Tahajjud 04:30-05:00");
    expect(b).toHaveLength(2); // Sehri and Fajr come from the city's real times, not blocks
    expect(RoutineParseSchema.safeParse(heuristicParse(t)).success).toBe(true);
    expect(heuristicParse(t).notes?.join(" ")).toMatch(/Sehri and Fajr/);
  });
  it("sentences, commas and 'then' all work the same", () => {
    const b = flat("I wake at 4. Then I pray tahajjud. At 5 I eat sehri. At 5:40 I pray fajr. I sleep again 6 to 8. Uni 9 to 2.");
    expect(b).toEqual(expect.arrayContaining(["custom:Tahajjud 04:00-05:00", "sleep 06:00-08:00", "uni 09:00-14:00"]));
  });
  it("order the person says things does not matter when times are given", () => {
    const b = flat("at 5:40 I pray fajr, I woke up at 4:30, sehri at 5, and I sleep at 11pm");
    expect(b).toContain("sleep 23:00-04:30");
  });
  it("no times at all: understands the activities and places them sensibly, then asks", () => {
    const r = heuristicParse("i go for fajar I pray tahajud I go to uni/job etc");
    const b = r.routines.flatMap((x) => x.blocks.map((y) => `${y.type}${y.label ? ":" + y.label : ""} ${y.start}-${y.end}`));
    expect(b.some((x) => x.startsWith("custom:Tahajjud"))).toBe(true);
    expect(b.some((x) => x.startsWith("uni "))).toBe(true);
    expect(r.questions.join(" ")).toMatch(/guessed/i);
    expect(r.confidence).toBeLessThan(0.5);
  });
  it("Roman Urdu story", () => {
    const b = flat("raat 12 baje so jata hun, 4 baje uthta hun, tahajjud parhta hun, 5 baje sehri, fajr 5:40 pe, phir 9 baje se 1 baje tak university");
    expect(b).toEqual(expect.arrayContaining(["sleep 00:00-04:00", "custom:Tahajjud 04:00-05:00", "uni 09:00-13:00"]));
  });
  it("pronoun style without commas", () => {
    const b = flat("main subah 5 baje uthta hun phir 9 baje se 5 baje tak office jata hun raat 11 baje sota hun");
    expect(b).toEqual(expect.arrayContaining(["work 09:00-17:00", "sleep 23:00-05:00"]));
  });
  it("saade / sawa / paune and half past words", () => {
    expect(flat("raat 12 baje sota hun, saade 4 baje uthta hun")).toContain("sleep 00:00-04:30");
    expect(flat("sleep at 11pm and wake up at half past four")).toContain("sleep 23:00-04:30");
    expect(flat("sleep 11pm, quarter to five wake up")).toContain("sleep 23:00-04:45");
  });
  it("Urdu script and Urdu digits", () => {
    const b = flat("رات ۱۲ بجے سے صبح ۴ بجے تک سونا، صبح ۹ سے ۵ دفتر");
    expect(b).toEqual(expect.arrayContaining(["sleep 00:00-04:00", "work 09:00-17:00"]));
  });
});

describe("am/pm and clock formats", () => {
  it("guesses am/pm from what the activity normally is", () => {
    const b = flat("sleep 11 to 4, uni 9 to 2, gym 5 to 6");
    expect(b).toEqual(expect.arrayContaining(["sleep 23:00-04:00", "uni 09:00-14:00", "custom:Gym 17:00-18:00"]));
  });
  it("explicit am/pm and 24-hour times", () => {
    expect(flat("sleep 10pm to 3:30am, work 9am to 6pm")).toEqual(expect.arrayContaining(["sleep 22:00-03:30", "work 09:00-18:00"]));
    expect(flat("sleep 23:30 to 04:30, work 08:00 to 17:00")).toEqual(expect.arrayContaining(["sleep 23:30-04:30", "work 08:00-17:00"]));
  });
  it("space, dot and compact minutes", () => {
    expect(flat("sleep at 11 30 pm wake at 4.30")).toContain("sleep 23:30-04:30");
    expect(flat("uni at 930 till 2")).toContain("uni 09:30-14:00");
  });
  it("from/till/until/between", () => {
    expect(flat("work from 8 till 4")).toContain("work 08:00-16:00");
    expect(flat("between 9 and 5 I work")).toContain("work 09:00-17:00");
    expect(flat("uni until 2, starts at 9")).toEqual(expect.arrayContaining(["uni 09:00-14:00"]));
  });
  it("midnight and noon", () => {
    expect(flat("sleep at midnight and wake at 4:30")).toContain("sleep 00:00-04:30");
  });
  it("night shift crosses midnight", () => {
    expect(flat("night shift 10pm to 6am")).toContain("work 22:00-06:00");
  });
  it("durations", () => {
    expect(flat("gym at 6pm for 1 hour")).toContain("custom:Gym 18:00-19:00");
    expect(flat("lunch at 1 for 30 minutes")).toContain("meal:Lunch 13:00-13:30");
    expect(flat("I sleep 6 hours from 11pm")).toContain("sleep 23:00-05:00");
    expect(flat("nap 2 to 3")).toContain("sleep:Nap 14:00-15:00");
  });
  it("two ranges for one activity", () => {
    expect(flat("office 9 to 1 and 2 to 6")).toEqual(expect.arrayContaining(["work 09:00-13:00", "work 14:00-18:00"]));
  });
});

describe("commute, meals and other activities", () => {
  it("leave / reach makes a commute", () => {
    expect(flat("leave home at 8, reach office at 9, work 9 to 5")).toEqual(expect.arrayContaining(["commute 08:00-09:00", "work 09:00-17:00"]));
  });
  it("activities in a list keep their order", () => {
    expect(flat("uni 9 to 2 then gym 5 to 6 then dinner at 8")).toEqual(expect.arrayContaining(["uni 09:00-14:00", "custom:Gym 17:00-18:00", "meal:Dinner 20:00-20:30"]));
  });
  it("unknown activity words become a custom block with that name", () => {
    expect(flat("on fridays I go to masjid 12 to 2").join(" ")).toMatch(/custom:Masjid 12:00-14:00/);
  });
});

describe("days", () => {
  it("separates routines by day sets", () => {
    const r = ROUT("uni mon and wed 10 to 2, job tue thu 9 to 5");
    expect(r).toEqual(expect.arrayContaining(["monwed|uni 10:00-14:00", "tuethu|work 09:00-17:00"]));
  });
  it("weekdays vs weekends", () => {
    const r = ROUT("weekdays I work 9 to 5. On weekends I sleep till 10");
    expect(r.some((x) => x.startsWith("montuewedthufri|") && x.includes("work 09:00-17:00"))).toBe(true);
    expect(r.some((x) => x.startsWith("sunsat|") && x.includes("sleep"))).toBe(true);
  });
  it("a sentence that opens with days applies them to everything in it", () => {
    const r = ROUT("On weekdays I wake at 4:30, pray tahajjud, go to office at 8:30 till 5. On weekends I sleep till 9");
    expect(r.find((x) => x.startsWith("montuewedthufri|"))).toMatch(/custom:Tahajjud 04:30-05:00;work 08:30-17:00/);
  });
  it("sleep with no days is in every group so no day is left without it", () => {
    const r = ROUT("I work 9 to 5 and sleep 11pm to 4am");
    expect(r).toHaveLength(2);
    expect(r.every((x) => x.includes("sleep 23:00-04:00"))).toBe(true);
  });
});

describe("Quran and Taraweeh preferences", () => {
  it("reading time after Fajr and before Iftar", () => {
    const p = heuristicParse("I read quran after fajr and before iftar").preferences;
    expect(p?.readingPrefs).toEqual(expect.arrayContaining([expect.objectContaining({ when: "after", anchor: "fajr" }), expect.objectContaining({ when: "before", anchor: "maghrib" })]));
    expect(p?.preferredSlots).toEqual(expect.arrayContaining(["after_fajr", "before_iftar"]));
  });
  it("exact reading time", () => {
    const p = heuristicParse("I read quran at 9 pm for 30 minutes").preferences;
    expect(p?.readingPrefs?.[0]).toMatchObject({ when: "exact", time: "21:00", minutes: 30 });
  });
  it("Roman Urdu 'fajr ke baad'", () => {
    expect(heuristicParse("fajr ke baad quran padhta hun").preferences?.readingPrefs?.[0]).toMatchObject({ when: "after", anchor: "fajr" });
  });
  it("Taraweeh rakat", () => {
    const p = heuristicParse("taraweeh 8 rakat at home").preferences;
    expect(p?.taraweeh).toBe(true);
    expect(p?.taraweehRakat).toBe(8);
  });
});

describe("typos, case and noise", () => {
  it("misspelled words", () => {
    expect(flat("I go to unversity 9 to 3 and sleap 11 to 5")).toEqual(expect.arrayContaining(["uni 09:00-15:00", "sleep 23:00-05:00"]));
  });
  it("capitals and extra spaces", () => {
    expect(flat("  SLEEP   11PM   TO   4AM  ")).toContain("sleep 23:00-04:00");
  });
  it("numbers that are not times are ignored", () => {
    expect(flat("I pray 20 rakat taraweeh and read 3 pages, work 9 to 5")).toEqual(expect.arrayContaining(["work 09:00-17:00"]));
  });
  it("garbage and empty input never throw and never invent", () => {
    for (const t of ["hello", "I have a busy day", "???", "123", "9", "at at at", "a".repeat(1400)]) {
      const r = heuristicParse(t);
      expect(RoutineParseSchema.safeParse(r).success).toBe(true);
      expect(r.routines.flatMap((x) => x.blocks)).toHaveLength(0);
    }
  });
  it("never returns blocks that fail the schema", () => {
    for (const t of ["sleep 25 to 70", "work 9:99 to 5", "uni 0 to 0", "gym 12 to 12", "sleep at 12 and nothing else"]) expect(RoutineParseSchema.safeParse(heuristicParse(t)).success).toBe(true);
  });
});

describe("user's own Fajr / Sehri times versus the city's", () => {
  it("mentions the difference when the city's times are known", () => {
    const r = heuristicParse("wake at 4:30, sehri at 5, fajr at 6:30", { fajr: 312 });
    expect(r.notes?.join(" ")).toMatch(/Fajr is about 6:30 am, but for your city on day 1 it is 5:12 am/);
  });
});

describe("more real-world phrasings", () => {
  it("teaching and tutoring on certain days", () => {
    expect(ROUT("I teach tuition from 4 to 6 on sat and sun")[0]).toMatch(/^sunsat\|uni 16:00-18:00/);
  });
  it("rest in the afternoon is not night sleep", () => {
    expect(flat("sleep 11pm to 4am, rest 4 to 6")).toEqual(expect.arrayContaining(["sleep 23:00-04:00", "sleep:Rest 16:00-18:00"]));
  });
  it("a bare number after an activity word is a time", () => {
    expect(flat("sleep 11:30, dinner 7")).toContain("meal:Dinner 19:00-19:30");
  });
  it("'roz' on a personal thing does not split the day groups", () => {
    const r = ROUT("main roz 3 baje uthta hun, 9 baje se 4 baje tak job, raat ko 11 baje so jata hun");
    const mf = r.filter((x) => x.startsWith("montuewedthufri|"));
    expect(mf).toHaveLength(1);
    expect(mf[0]).toMatch(/work 09:00-16:00/);
    // every day appears in exactly one routine
    const days = r.flatMap((x) => x.split("|")[0].match(/.{3}/g) ?? []);
    expect(new Set(days).size).toBe(days.length);
  });
  it("two untimed things in a row share the gap in order", () => {
    const b = flat("work 9 to 6, then come home and eat dinner, sleep at 10");
    expect(b).toEqual(expect.arrayContaining(["work 09:00-18:00", "family 18:00-19:30", "meal 19:30-20:00", "sleep 22:00-09:00"]));
  });
  it("the same activity in two sentences", () => {
    expect(flat("I work two jobs: morning 7 to 12 and evening 6 to 10")).toEqual(expect.arrayContaining(["work 07:00-12:00", "work 18:00-22:00"]));
  });
  it("classes start at / end at", () => {
    expect(flat("classes start at 9 and end at 2")).toContain("uni 09:00-14:00");
  });
  it("no spaces or commas between events", () => {
    expect(flat("wake 4 pray tahajjud 4:15 sehri 4:45")).toContain("custom:Tahajjud 04:15-04:45");
  });
});
