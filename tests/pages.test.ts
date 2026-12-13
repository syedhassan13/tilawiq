import { describe, expect, it } from "vitest";
import { pagesDone, pagesIn } from "../src/lib/engine/quran";
import { meta } from "./fixtures";

describe("page counting", () => {
  it("whole Quran is 604 pages", () => {
    expect(pagesIn(meta, 0, meta.total - 1)).toBeCloseTo(604, 3);
    expect(pagesDone(meta, new Uint8Array(meta.total).fill(1))).toBeCloseTo(604, 3);
  });
  it("last para is 23 pages, not the flat-average ~55", () => {
    const juz30 = pagesIn(meta, meta.juzStart[29], meta.total - 1);
    expect(juz30).toBeCloseTo(23, 1);
  });
});
