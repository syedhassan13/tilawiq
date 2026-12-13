import type { RoutineParse } from "./schema";
import { DAY_KEYS } from "./schema";

/**
 * Deterministic fallback when no LLM key is configured or every provider fails.
 * Understands the common shapes in English / Roman Urdu / Urdu ("9 to 5 office", "subah 9 se 5 office", "صبح 9 سے 5 دفتر").
 */
type BT = RoutineParse["routines"][number]["blocks"][number]["type"];

const EAST = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";
const normDigits = (s: string) => s.replace(/[٠-٩۰-۹]/g, (c) => String(EAST.indexOf(c) % 10));

const TYPE_WORDS: [BT, RegExp][] = [
  ["sleep", /\b(sleep|sleeping|sona|soti|sota|neend|nap|rest)\b|سونا|نیند|آرام/],
  ["uni", /\b(uni|university|class|classes|lecture|lectures|college|school|campus|padhai|exam)\b|یونیورسٹی|کلاس|کالج|اسکول|پڑھائی/],
  ["business", /\b(business|shop|dukan|store|market|karobar|karobaar)\b|کاروبار|دکان/],
  ["work", /\b(work|job|office|duty|shift|kaam|naukri|nokri|employment|internship)\b|دفتر|نوکری|ملازمت|کام|ڈیوٹی/],
  ["commute", /\b(commute|travel|travelling|drive|driving|bus|metro|safar|aana jana|aana-jana)\b|سفر/],
  ["family", /\b(family|kids|children|bachay|bachon|ghar|home|parents|cook|cooking)\b|گھر|بچوں|خاندان/],
  ["meal", /\b(lunch|dinner|meal|khana|sehri|suhoor|iftar)\b|کھانا/],
];

const DAY_WORDS: [number, RegExp][] = [
  [1, /\b(mon|monday|peer|pir|somwar)\b|پیر/],
  [2, /\b(tue|tues|tuesday|mangal|mangl)\b|منگل/],
  [3, /\b(wed|wednesday|budh)\b|بدھ/],
  [4, /\b(thu|thur|thurs|thursday|jumeraat|jumerat)\b|جمعرات/],
  [5, /\b(fri|friday|juma|jumma|jumaa)\b|جمعہ/],
  [6, /\b(sat|saturday|hafta|haftay)\b|ہفتہ/],
  [0, /\b(sun|sunday|itwar|itwaar|ittwar)\b|اتوار/],
];

const BAJE = String.raw`(?:\s*(?:baje|bje|o'?clock|بجے))?`;
const DAYPART = String.raw`(?:(?:subah|subha|sabah|raat|rat|shaam|sham|morning|night|evening|صبح|رات|شام)\s*)?`;
const RANGE = new RegExp(String.raw`(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?${BAJE}\s*(?:to|se|-|–|—|till|until|tak|سے|تا)\s*${DAYPART}(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?`, "i");

function hour24(h: number, m: number, ap: string | undefined): number {
  if (ap) {
    const pm = ap.toLowerCase().startsWith("p");
    return ((h % 12) + (pm ? 12 : 0)) * 60 + m;
  }
  return h * 60 + m;
}
const fmt = (min: number) => `${String(Math.floor(((min % 1440) + 1440) % 1440 / 60)).padStart(2, "0")}:${String((((min % 1440) + 1440) % 1440) % 60).padStart(2, "0")}`;

function detectDays(s: string): number[] | null {
  if (/\b(weekdays?|mon\s*[-–to]+\s*fri|monday\s*(to|-)\s*friday)\b|پیر سے جمعہ/.test(s)) return [1, 2, 3, 4, 5];
  if (/\b(weekends?)\b/.test(s)) return [6, 0];
  if (/\b(daily|everyday|every day|roz|rozana|har roz)\b|روزانہ|ہر روز/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  const out = DAY_WORDS.filter(([, re]) => re.test(s)).map(([d]) => d);
  return out.length ? out : null;
}

export function heuristicParse(raw: string): RoutineParse {
  const text = normDigits(raw.toLowerCase());
  const clauses = text.split(/[,.;\n]|\band\b|\baur\b|\bphir\b|\bplus\b|\bthen\b|\bor\b| اور /).map((c) => c.trim()).filter(Boolean);
  const globalDays = detectDays(text);
  const questions: string[] = [];
  const items: { type: BT; start: number; end: number; days: number[] | null; label?: string }[] = [];
  let morningHint = false;
  let eveningHint = false;

  for (const clause of clauses) {
    const m = RANGE.exec(clause);
    if (!m) continue;
    const typeHit = TYPE_WORDS.find(([, re]) => re.test(clause));
    const type: BT = typeHit?.[0] ?? "custom";
    const h1 = Number(m[1]);
    const h2 = Number(m[4]);
    if (h1 > 24 || h2 > 24) continue;
    const mm1 = Number(m[2] ?? 0);
    const mm2 = Number(m[5] ?? 0);
    let s = hour24(h1, mm1, m[3]);
    let e = hour24(h2, mm2, m[6] ?? (m[3] && !m[6] && type !== "sleep" ? undefined : undefined));
    const suffixGiven = !!m[3] || !!m[6];
    morningHint = /\b(subah|subha|sabah|morning)\b|صبح/.test(clause);
    eveningHint = /\b(raat|rat|night|shaam|sham|evening)\b|رات|شام/.test(clause);
    if (!suffixGiven) {
      if (type === "sleep") {
        // "11 to 4", "12 to 4": start is at night, end is early morning
        if (h1 >= 8 && h1 <= 11) s = (h1 + 12) * 60 + mm1;
        else if (h1 === 12) s = mm1;
        if (h2 === 12) e = 12 * 60 + mm2;
      } else {
        if (h1 >= 1 && h1 <= 6 && !morningHint) s = (h1 + 12) * 60 + mm1; // "2 to 6" in the afternoon
        if (e <= s || (h2 >= 1 && h2 <= 8 && h1 >= 7)) e = h2 < 12 ? (h2 + 12) * 60 + mm2 : h2 * 60 + mm2; // "9 to 5" => 17:00
        if (eveningHint && h1 >= 1 && h1 <= 11) s = (h1 + 12) * 60 + mm1;
        if (e <= s) e = s + 60;
      }
    }
    items.push({ type, start: s % 1440, end: e % 1440, days: detectDays(clause), label: typeHit ? undefined : clause.slice(0, 30) });
  }

  const hasTaraweeh = /\b(taraweeh|tarawih|taraveeh|traweeh)\b|تراویح/.test(text);
  const rakat = /\b(20|8)\s*(rakat|rakaat|rak'?ah|raka'?at)\b/.exec(text)?.[1];

  // group by the days each block applies to (explicit days, else the text-level days, else Mon-Fri)
  const groups = new Map<string, { days: number[]; blocks: typeof items }>();
  const fallbackDays = globalDays ?? [1, 2, 3, 4, 5];
  for (const it of items) {
    const days = [...(it.days ?? fallbackDays)].sort((a, b) => a - b);
    const key = days.join(",");
    if (!groups.has(key)) groups.set(key, { days, blocks: [] });
    groups.get(key)!.blocks.push(it);
  }
  // sleep blocks without explicit days belong to every group
  const sleepAll = items.filter((i) => i.type === "sleep" && !i.days);
  for (const g of groups.values()) for (const s of sleepAll) if (!g.blocks.includes(s)) g.blocks.push(s);

  const NAMES: Record<string, string> = { uni: "University", work: "Job", business: "Business", commute: "Commute", family: "Family", sleep: "Sleep", meal: "Meals", custom: "Routine" };
  const routines = [...groups.values()].map((g) => {
    const dom = g.blocks.find((b) => b.type !== "sleep" && b.type !== "commute")?.type ?? g.blocks[0].type;
    const dedup = g.blocks.filter((b, i, a) => a.findIndex((x) => x.type === b.type && x.start === b.start && x.end === b.end) === i);
    return {
      name: groups.size > 1 ? `${NAMES[dom]} (${g.days.map((d) => DAY_KEYS[d]).join("/")})` : NAMES[dom],
      days: g.days.map((d) => DAY_KEYS[d]),
      blocks: dedup.map((b) => ({ type: b.type, label: b.label, start: fmt(b.start), end: fmt(b.end) })),
    };
  });

  if (!items.length) questions.push("I could not find any times. Try something like “office 9 to 5, uni Mon/Wed 10 to 2, sleep 11pm to 4am”.");
  else {
    if (!items.some((i) => i.type === "sleep")) questions.push("When do you usually sleep? (e.g. “sleep 11pm to 4am”)");
    if (!globalDays && !items.some((i) => i.days)) questions.push("Which days does this apply to? I assumed Monday to Friday.");
  }
  if (hasTaraweeh) questions.push("Do you pray Taraweeh at the masjid or at home?");

  return {
    routines,
    preferences: { taraweeh: hasTaraweeh || undefined, taraweehRakat: rakat ? Number(rakat) : undefined },
    confidence: items.length ? Math.min(0.7, 0.35 + 0.1 * items.length) : 0.1,
    questions: questions.slice(0, 5),
  };
}
