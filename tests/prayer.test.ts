import { describe, expect, it } from "vitest";
import { cityById, prayerMinutes } from "@/lib/prayer";

// Reference values from the Aladhan API (method=1 Karachi, school=1 Hanafi) for 2027-02-08, fetched 13 Dec 2026.
const REF: Record<string, [string, string, string, string, string, string]> = {
  karachi: ["05:53", "07:11", "12:46", "16:45", "18:22", "19:39"],
  lahore: ["05:28", "06:51", "12:17", "16:05", "17:43", "19:06"],
  london: ["05:34", "07:28", "12:15", "15:12", "17:02", "18:56"],
};
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

describe("prayer times vs Aladhan (±2 min)", () => {
  for (const [id, ref] of Object.entries(REF)) {
    it(id, () => {
      const p = prayerMinutes("2027-02-08", cityById(id));
      const mine = [p.fajr, p.sunrise, p.dhuhr, p.asr, p.maghrib, p.isha];
      mine.forEach((m, i) => expect(Math.abs(m - toMin(ref[i])), `${id} prayer #${i}`).toBeLessThanOrEqual(2));
    });
  }
  it("Hanafi Asr is later than Shafi Asr; other prayers unchanged", () => {
    const h = prayerMinutes("2027-02-08", cityById("karachi"), { madhab: "Hanafi" });
    const s = prayerMinutes("2027-02-08", cityById("karachi"), { madhab: "Shafi" });
    expect(h.asr - s.asr).toBeGreaterThan(30);
    expect(h.fajr).toBe(s.fajr);
  });
  it("per-prayer minute adjustments move only that prayer", () => {
    const a = prayerMinutes("2027-02-08", cityById("karachi"));
    const b = prayerMinutes("2027-02-08", cityById("karachi"), { adjust: { maghrib: 2 } });
    expect(b.maghrib - a.maghrib).toBe(2);
    expect(b.isha).toBe(a.isha);
  });
});
