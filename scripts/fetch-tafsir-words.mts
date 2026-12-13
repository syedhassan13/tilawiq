// Downloads a tafsir edition (default: English Al-Mukhtasar) from the pinned spa5k/tafsir_api commit and
// stores only per-ayah WORD COUNTS (no text) in data-src/tafsir-words.json. Used for time estimates.
import { readFileSync, writeFileSync } from "node:fs";

const SHA = "311a038bf532fa84566ca1bb2cdbeb210da3d5ed";
const SLUG = process.argv[2] ?? "en-tafsir-al-mukhtasar";
const OUT = process.argv[3] ?? "data-src/tafsir-words.json";
const AYAS = [...readFileSync("data-src/quran-data.xml", "utf8").matchAll(/<sura index="\d+" ayas="(\d+)"/g)].map((m) => +m[1]);

type AyahRow = { ayah: number; text?: string };
/** The CDN serves either a bare array or `{ ayahs: [...] }` depending on the edition. */
type SurahJson = AyahRow[] | { ayahs: AyahRow[] };

async function getSurah(s: number): Promise<SurahJson> {
  const urls = [
    `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@${SHA}/tafsir/${SLUG}/${s}.json`,
    `https://raw.githubusercontent.com/spa5k/tafsir_api/${SHA}/tafsir/${SLUG}/${s}.json`,
  ];
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const u of urls) {
      const r = await fetch(u);
      if (r.ok) return r.json();
    }
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
  throw new Error(`surah ${s}: all sources failed`);
}

async function main() {
  const out: number[] = [];
  for (let s = 1; s <= 114; s++) {
    const j = await getSurah(s);
    const counts: number[] = new Array(AYAS[s - 1]).fill(0);
    for (const a of (Array.isArray(j) ? j : j.ayahs)) counts[a.ayah - 1] += (a.text ?? "").trim().split(/\s+/).filter(Boolean).length;
    out.push(...counts);
    process.stdout.write(`${s} `);
  }
  writeFileSync(OUT, JSON.stringify(out));
  console.log("\nayahs:", out.length, "total words:", out.reduce((a, b) => a + b, 0));
}
main();
