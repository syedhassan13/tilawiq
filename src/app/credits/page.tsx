import Link from "next/link";
import { Wordmark } from "@/components/logo";

const ROWS: [string, string, string][] = [
  ["Quran text (Uthmani)", "Tanzil Project — tanzil.net", "Verbatim, unaltered. Copying permitted with attribution and a link to tanzil.net; the original notice ships in the data files."],
  ["Structure metadata (juz, ruku, page, sajda)", "Tanzil quran-data.xml", "CC-BY. Used to cut daily targets at natural stopping points."],
  ["English translation", "Saheeh International (via Tanzil)", "Translators' copyright. Tanzil: non-commercial use only — swap to Quran Foundation-licensed editions before commercial launch."],
  ["Urdu translation", "Fateh Muhammad Jalandhry (via Tanzil)", "Same terms as above."],
  ["Tafsir (lazy-loaded)", "Al-Mukhtasar (Tafsir Center for Quranic Studies), Tazkirul Quran (Wahiduddin Khan), Ibn Kathir, Al-Jalalayn, As-Saadi (Urdu), Bayan ul Quran (Dr. Israr Ahmad)", "Served through github.com/spa5k/tafsir_api (sources: QUL, quran.com, altafsir.com). Each edition keeps its publisher's licence."],
  ["Prayer times", "adhan-js (Batoul Apps)", "Computed on your device from your city. The method and Asr (Hanafi or Shafi'i) are set from your country and you can change them. Cross-checked against the Aladhan API."],
  ["Countries and cities", "GeoNames — geonames.org", "CC BY 4.0. Cities with 15,000+ people, with their position and time zone, used to work out prayer times anywhere in the world."],
  ["Fonts", "Amiri Quran, Noto Nastaliq Urdu, Cormorant Garamond, Geist", "SIL OFL / Apache — via Google Fonts."],
  ["AI", "Google Gemini Flash-Lite, Groq (free tiers), optional paid model", "AI only turns your words into routine times and rewords catch-up options. It never generates Quran text, translation or tafsir, and never does the scheduling maths."],
];

export default function Credits() {
  return (
    <div className=" min-h-dvh px-4 py-6">
      <div className="mx-auto max-w-xl space-y-4">
        <Link href="/"><Wordmark size={20} /></Link>
        <h1 className="font-display text-[27px] leading-[1.1] text-ink">Credits &amp; sources</h1>
        <p className="text-sm text-ink-muted">Every text you read in Tilawiq comes from a verified source named below. We never alter the Arabic text.</p>
        <ul className="space-y-3">
          {ROWS.map(([what, who, note]) => (
            <li key={what} className="rounded-lg border border-border bg-vellum p-4">
              <p className="text-xs uppercase tracking-wide text-gold-text">{what}</p>
              <p className="mt-0.5 font-medium text-ink">{who}</p>
              <p className="mt-1 text-sm text-ink-muted">{note}</p>
            </li>
          ))}
        </ul>
        <Link href="/today" className="inline-block text-sm text-vermillion underline underline-offset-2">← Back to the app</Link>
      </div>
    </div>
  );
}
