import { describe, expect, it } from "vitest";
import { heuristicParse } from "@/lib/ai/heuristic";
import { RoutineParseSchema } from "@/lib/ai/schema";
import { scrub } from "@/lib/ai/run";

const blocks = (t: string) => heuristicParse(t).routines.flatMap((r) => r.blocks.map((b) => `${b.type} ${b.start}-${b.end}`));

describe("rule-based routine parser (no-LLM fallback)", () => {
  it("English: 9 to 5 job + sleep", () => {
    const r = heuristicParse("I work 9 to 5 and sleep 11pm to 4am");
    expect(RoutineParseSchema.safeParse(r).success).toBe(true);
    expect(blocks("I work 9 to 5 and sleep 11pm to 4am")).toEqual(expect.arrayContaining(["work 09:00-17:00", "sleep 23:00-04:00"]));
  });
  it("Roman Urdu: subah 9 se 5 office, raat ko 12 se 4 sona", () => {
    const b = blocks("subah 9 se 5 office, raat ko 12 se 4 sona");
    expect(b).toContain("work 09:00-17:00");
    expect(b).toContain("sleep 00:00-04:00");
  });
  it("detects days and splits routines by day set", () => {
    const r = heuristicParse("uni mon wed 10 to 2, work tue thu 9 to 5");
    expect(r.routines.length).toBe(2);
    expect(r.routines.map((x) => x.days.join())).toEqual(expect.arrayContaining(["mon,wed", "tue,thu"]));
    expect(blocks("uni mon wed 10 to 2")).toContain("uni 10:00-14:00");
  });
  it("Urdu script with Urdu digits", () => {
    const r = heuristicParse("صبح ۹ سے ۵ دفتر، تراویح");
    expect(r.routines[0].blocks[0]).toMatchObject({ type: "work", start: "09:00", end: "17:00" });
    expect(r.preferences?.taraweeh).toBe(true);
  });
  it("does not invent blocks: asks questions instead", () => {
    const r = heuristicParse("I have a busy day");
    expect(r.routines).toEqual([]);
    expect(r.questions.length).toBeGreaterThan(0);
    expect(r.confidence).toBeLessThan(0.3);
  });
  it("asks about sleep when none is mentioned", () => {
    expect(heuristicParse("office 9 to 6").questions.join(" ")).toMatch(/sleep/i);
  });
});

describe("privacy scrub", () => {
  it("removes emails and phone numbers before text leaves the server", () => {
    const s = scrub("I am Sam, mail sam@example.com or call +92 300 1234567. Work 9 to 5");
    expect(s).not.toMatch(/example\.com|1234567/);
    expect(s).toMatch(/9 to 5/);
  });
});

describe("heuristic parser: Roman Urdu with baje / day-part words", () => {
  it("parses 'raat 12 baje se subah 5 baje tak sota hun'", async () => {
    const { heuristicParse } = await import("../src/lib/ai/heuristic");
    const r = heuristicParse("mai university jata hun 9 se 3, raat 12 baje se subah 5 baje tak sota hun");
    const blocks = r.routines.flatMap((x) => x.blocks);
    expect(blocks.find((b) => b.type === "uni")).toMatchObject({ start: "09:00", end: "15:00" });
    expect(blocks.find((b) => b.type === "sleep")).toMatchObject({ start: "00:00", end: "05:00" });
  });
});
