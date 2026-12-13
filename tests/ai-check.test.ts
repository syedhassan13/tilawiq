import { describe, expect, it } from "vitest";
import { checkParse, extractJson, mentionedHours } from "@/lib/ai/check";
import { parseRoutine } from "@/lib/ai/run";
import { cleanKey, providerChain } from "@/lib/ai/providers";
import type { RoutineParse } from "@/lib/ai/schema";

const mk = (blocks: RoutineParse["routines"][number]["blocks"], extra: Partial<RoutineParse> = {}): RoutineParse => ({
  routines: [{ name: "My day", days: ["mon", "tue", "wed", "thu", "fri"], blocks }],
  confidence: 0.9,
  questions: [],
  ...extra,
});

describe("checking what an AI model returned", () => {
  const text = "I sleep at 12 than woke at 4 30 than pray tahajud than at 5 I eat sheri at 5 40 praya faajr";
  it("reads which hours the person actually wrote", () => {
    const h = mentionedHours(text);
    expect([0, 12, 4, 16, 5, 17].every((x) => h.has(x))).toBe(true);
    expect(h.has(9)).toBe(false);
  });
  it("removes prayer / sehri blocks the model added", () => {
    const r = checkParse(
      mk([
        { type: "sleep", start: "00:00", end: "04:30" },
        { type: "custom", label: "Tahajjud", start: "04:30", end: "05:00" },
        { type: "meal", label: "Sehri", start: "05:00", end: "05:40" },
        { type: "custom", label: "Fajr prayer", start: "05:40", end: "05:55" },
      ]),
      text,
    );
    expect(r.data.routines[0].blocks.map((b) => b.label ?? b.type)).toEqual(["sleep", "Tahajjud"]);
    expect(r.removed.length).toBe(2);
  });
  it("removes a block whose times are nowhere in the text (made up)", () => {
    const r = checkParse(mk([{ type: "sleep", start: "00:00", end: "04:30" }, { type: "work", start: "10:00", end: "15:00" }]), text);
    expect(r.data.routines[0].blocks).toHaveLength(1);
    expect(r.data.notes?.join(" ")).toMatch(/not in what you wrote/);
  });
  it("keeps a block marked as a guess, asks about it and lowers confidence", () => {
    const r = checkParse(mk([{ type: "sleep", start: "00:00", end: "04:30" }, { type: "uni", label: "Classes (guess)", start: "09:00", end: "14:00" }]), text);
    expect(r.data.routines[0].blocks.find((b) => b.type === "uni")?.label).toBe("Classes");
    expect(r.data.questions[0]).toMatch(/guessed the hours for Classes/);
    expect(r.data.confidence).toBeLessThan(0.9);
  });
  it("drops zero-length and duplicate blocks and sorts by time", () => {
    const r = checkParse(mk([{ type: "uni", start: "09:00", end: "09:00" }, { type: "sleep", start: "00:00", end: "04:30" }, { type: "sleep", start: "00:00", end: "04:30" }]), "sleep 12 to 4:30, uni 9");
    expect(r.data.routines[0].blocks).toHaveLength(1);
  });
  it("a text with no times at all keeps the model's blocks (they are all guesses)", () => {
    const r = checkParse(mk([{ type: "custom", label: "Tahajjud", start: "03:30", end: "04:00" }]), "I pray tahajjud");
    expect(r.data.routines[0].blocks).toHaveLength(1);
  });
});

describe("reading a model's reply", () => {
  it("finds JSON inside fences or chatter", () => {
    expect(extractJson('Sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson("no json here")).toBeNull();
    expect(extractJson("{broken")).toBeNull();
  });
});

describe("without a Groq key", () => {
  it("has no providers and the rules answer", async () => {
    const saved = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    expect(providerChain("free")).toHaveLength(0);
    const out = await parseRoutine("I sleep at 12 than woke at 4 30 than pray tahajud", "free");
    expect(out.provider).toBe("rules");
    expect(out.fellBack).toBe(true);
    expect(out.data.routines[0].blocks.map((b) => b.type)).toContain("sleep");
    if (saved) process.env.GROQ_API_KEY = saved;
  });
  it("Groq is used for free users too, best model first", () => {
    process.env.GROQ_API_KEY = "test";
    const labels = providerChain("free").map((p) => `${p.name}:${p.label}`);
    expect(labels[0]).toBe("groq:openai/gpt-oss-120b");
    expect(labels).toContain("groq:llama-3.3-70b-versatile");
    expect(labels.some((l) => /gemini/i.test(l))).toBe(false);
    delete process.env.GROQ_API_KEY;
  });
});

describe("cleaning an API key", () => {
  it("drops an invisible byte-order mark, quotes and spaces", () => {
    expect(cleanKey(String.fromCharCode(65279) + "gsk_abc123")).toBe("gsk_abc123");
    expect(cleanKey(" \"gsk_abc123\" " + String.fromCharCode(13, 10))).toBe("gsk_abc123");
    expect(cleanKey(undefined)).toBe("");
  });
});
