// Builds the bundled Quran data in public/quran/ from the verbatim Tanzil sources in data-src/.
// The Arabic text and translations are copied UNALTERED (one string per ayah, global order).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const read = (f: string) => readFileSync(`data-src/${f}`, "utf8");
const OUT = "public/quran";
mkdirSync(OUT, { recursive: true });

function parseTxt(f: string): string[] {
  const out: string[] = [];
  for (const line of read(f).split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [s, a, ...rest] = line.split("|");
    out.push(rest.join("|"));
    if (+s < 1 || +a < 1) throw new Error("bad line " + line);
  }
  if (out.length !== 6236) throw new Error(`${f}: expected 6236 ayahs, got ${out.length}`);
  return out;
}

const arabic = parseTxt("uthmani.txt");
const en = parseTxt("en.sahih.txt");
const ur = parseTxt("ur.jalandhry.txt");
const tafsirWords: number[] = JSON.parse(read("tafsir-words.json"));

const xml = read("quran-data.xml");
const attr = (tag: string, name: string) => (t: string) => +(new RegExp(`${name}="([0-9]+)"`).exec(t)?.[1] ?? NaN);
const suras = [...xml.matchAll(/<sura ([^>]*?)\/>/g)].map((m) => {
  const g = (n: string) => new RegExp(`${n}="([^"]*)"`).exec(m[1])![1];
  return { i: +g("index"), ayas: +g("ayas"), start: +g("start"), name: g("name"), tname: g("tname"), ename: g("ename"), type: g("type"), rukus: +g("rukus") };
});
const startIdx = (tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag} ([^>]*?)/>`, "g"))].map((m) => {
    const s = attr(tag, "sura")(m[1]); 
    const a = attr(tag, "aya")(m[1]);
    return suras[s - 1].start + a - 1;
  });
const juzStart = startIdx("juz");
const rukuStart = startIdx("ruku");
const pageStart = startIdx("page");
const sajda = startIdx("sajda");
if (suras.length !== 114 || juzStart.length !== 30 || rukuStart.length !== 556 || pageStart.length !== 604) {
  throw new Error(`metadata counts off: ${suras.length} ${juzStart.length} ${rukuStart.length} ${pageStart.length}`);
}
for (const arr of [juzStart, rukuStart, pageStart]) for (let i = 1; i < arr.length; i++) if (arr[i] <= arr[i - 1]) throw new Error("starts not increasing");
if (suras.reduce((a, s) => a + s.ayas, 0) !== 6236) throw new Error("ayah total");

// Arabic base letters only (ignore harakat / marks / symbols) - used purely as a time-estimate weight.
const BISMILLAH_WORDS = 4; // Tanzil prepends the 4-word Bismillah to ayah 1 (spelling varies slightly, e.g. surahs 95 and 97)
const BISMILLAH = arabic[0];
const letters = (t: string) => [...t].filter((c) => /[\u0621-\u064A\u0671]/.test(c)).length;
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

// Tanzil prepends the Bismillah to ayah 1 of every surah except 1 and 9; record that so the reader can show it as a header.
const bismillahPrefixed = suras.filter((s) => s.i !== 1 && s.i !== 9).every((s) => words(arabic[s.start]) > BISMILLAH_WORDS && arabic[s.start].startsWith("ب"));
if (!bismillahPrefixed) throw new Error("unexpected bismillah layout");

const weights = {
  letters: arabic.map(letters),
  en: en.map(words),
  ur: ur.map(words),
  tafsir: tafsirWords,
};

const meta = { suras, juzStart, rukuStart, pageStart, sajda, bismillah: BISMILLAH, bismillahWords: BISMILLAH_WORDS, total: 6236 };
const w = (f: string, d: unknown) => writeFileSync(`${OUT}/${f}`, JSON.stringify(d));
w("arabic.json", arabic);
w("en.sahih.json", en);
w("ur.jalandhry.json", ur);
w("meta.json", meta);
w("weights.json", weights);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
console.log({ letters: sum(weights.letters), enWords: sum(weights.en), urWords: sum(weights.ur), tafsirWords: sum(weights.tafsir), sajda: sajda.length });
