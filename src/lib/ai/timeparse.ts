import { conceptOf, MIN_WORDS, NUM_WORDS } from "./lexicon";

/**
 * Clock-time reading for the rule-based routine parser: "4 30", "430", "4:30pm", "half past four", "sawa 5", "12 baje raat",
 * plus am/pm inference from what the activity usually is (sleep starts at night, work starts in the morning, sehri is before dawn...).
 */
const EAST = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";
export const normDigits = (s: string) => s.replace(/[٠-٩۰-۹]/g, (c) => String(EAST.indexOf(c) % 10));

const B0 = "(?<![\\p{L}\\p{N}])";
const B1 = "(?![\\p{L}\\p{N}])";
const W = Object.keys(NUM_WORDS).join("|");
const wn = (x: string): number => (/^\d+$/.test(x) ? Number(x) : NUM_WORDS[x]);
const hm = (h: number, m: number) => `${h}:${String(m).padStart(2, "0")}`;

/** Multi-word phrases collapsed to single vocabulary words. */
const PHRASES: [RegExp, string][] = [
  [/\b(?:wake(?:s|d)?[\s-]?up|woke[\s-]?up|get(?:ting)?\s+up|got\s+up|get\s+out\s+of\s+bed|rise\s+and\s+shine)\b/g, " wakeup "],
  [/\b(?:go(?:es|ing)?|went)\s+to\s+(?:bed|sleep)\b|\bsleep\s+time\b|\bhit\s+the\s+(?:bed|sack)\b|\bturn\s+in\b/g, " sleep "],
  [/\bbreak(?:ing)?\s+(?:my\s+|the\s+)?fast\b/g, " iftar "],
  [/\bpre[-\s]?dawn\s+(?:meal|food)\b/g, " sehri "],
  [/\bnight\s+(?:prayer|namaz|salah)\b/g, " tahajjud "],
  [/\bso\s+(?:jata|jati|jaata|jaati|jaunga|jaungi|jaonga|jaongi|jate|jaye|jao)\b/g, " sleep "],
  [/\b(?:uth|jaag|jag)\s+(?:jata|jati|jaata|jaati|jaunga|jaungi|jaonga|jaongi|jate)\b/g, " wakeup "],
  [/\bwork[\s-]?out\b/g, " workout "],
  [/\b(?:so|ok|okay|etc|etcetera|like|just|basically|actually|usually|normally|generally|typically)\b/g, " "],
  [/(\d)\s*[-]?\s*ish\b/g, "$1"],
];

export function prep(raw: string): string {
  let s = normDigits(raw.normalize("NFKC").toLowerCase()).replace(/[’‘`´]/g, "'").replace(/[​-‏‪-‮]/g, "");
  s = s.replace(/\bbetween\s+(\d[\d:.]*\s*(?:am|pm|a\.m\.|p\.m\.)?)\s+(?:and|aur)\s+(\d[\d:.]*)/g, "$1 to $2");
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  s = s.replace(/(\d{1,2})\s*(?:o'?clock\s*)?\b(midnight|noon|midday)\b/g, "$2");
  return s.replace(/[ \t]+/g, " ");
}

/** "half past four" -> "4:30", "sawa 5" -> "5:15", "saade 4" -> "4:30", "paune 5" -> "4:45", "four thirty" -> "4:30", "char baje" -> "4 baje". */
export function numWords(s: string): string {
  const num = `(${W}|\\d{1,2})`;
  const rep = (re: RegExp, f: (...a: string[]) => string) => {
    s = s.replace(re, (...a) => f(...(a as string[])));
  };
  rep(new RegExp(`${B0}(half past|quarter past|quarter to)\\s+${num}${B1}`, "giu"), (_, k, n) => {
    const h = wn(n);
    return k === "half past" ? hm(h, 30) : k === "quarter past" ? hm(h, 15) : hm(h === 1 ? 12 : h - 1, 45);
  });
  rep(new RegExp(`${B0}(?:saade|sade|sarhe|saray|saraay|ساڑھے)\\s+${num}${B1}`, "giu"), (_, n) => hm(wn(n), 30));
  rep(new RegExp(`${B0}(?:sawa|سوا)\\s+${num}${B1}`, "giu"), (_, n) => hm(wn(n), 15));
  rep(new RegExp(`${B0}(?:paune|paun|pone|پونے)\\s+${num}${B1}`, "giu"), (_, n) => hm(wn(n) === 1 ? 12 : wn(n) - 1, 45));
  rep(new RegExp(`${B0}(?:dhai|dhaai|adhai|ڈھائی)(?=\\s*(?:baje|bje|بجے))`, "giu"), () => "2:30");
  rep(new RegExp(`${B0}(?:derh|dedh|derrh|dheh|ڈیڑھ)(?=\\s*(?:baje|bje|بجے))`, "giu"), () => "1:30");
  const mins = Object.keys(MIN_WORDS).map((k) => k.replace(/ /g, "[ -]")).join("|");
  rep(new RegExp(`${B0}${num}[ -]+(${mins})${B1}`, "giu"), (_, n, m) => hm(wn(n), MIN_WORDS[m.toLowerCase().replace(/-/g, " ")] ?? 0));
  // "four to five", "char se panch": number words on both sides of a range connector
  rep(new RegExp(`${B0}(${W})\\s*(se|to|-|till|until|tak|سے)\\s*(${W})${B1}`, "giu"), (_, a, c, b) => `${wn(a)} ${c} ${wn(b)}`);
  // a number word followed by a clock word, or following a time preposition
  rep(new RegExp(`${B0}(${W})(?=\\s*(?:baje|bje|bajay|بجے|o'?clock|oclock|am|pm|a\\.m\\.|p\\.m\\.))`, "giu"), (_, n) => String(wn(n)));
  rep(new RegExp(`(\\b(?:at|by|till|until|til|around|about|from|after|before)\\s+)(${W})${B1}`, "giu"), (_, p, n) => (/^(do|che|chay)$/i.test(n) ? _ : `${p}${wn(n)}`));
  return s;
}

/** "2 hours", "an hour", "half an hour", "ek ghanta", "1.5 hours", "1 hour 30 min" -> ⟦dMINUTES⟧ */
export function maskDurations(s: string): string {
  const U = "(hours?|hrs?|hr|ghanta|ghantay|ghante|ghantey|گھنٹے|گھنٹہ|minutes?|mins?|min|منٹ)";
  const unitMin = (u: string) => (/^(h|ghan|گھن)/i.test(u) ? 60 : 1);
  s = s.replace(new RegExp(`${B0}(?:half\\s+an?\\s+hour|half\\s+hour|aadha\\s+ghanta|aadha\\s+ghantah|آدھا\\s+گھنٹہ)${B1}`, "giu"), "⟦d30⟧");
  s = s.replace(new RegExp(`${B0}(?:dedh|derh)\\s+(?:ghanta|ghante|ghantay|hour)${B1}`, "giu"), "⟦d90⟧");
  s = s.replace(new RegExp(`${B0}(?:dhai|dhaai)\\s+(?:ghante|ghantay|ghanta|hours)${B1}`, "giu"), "⟦d150⟧");
  s = s.replace(new RegExp(`${B0}(?:paun|pona)\\s+(?:ghanta|ghante|hour)${B1}`, "giu"), "⟦d45⟧");
  s = s.replace(new RegExp(`${B0}(?:sawa)\\s+(?:ghanta|ghante|hour)${B1}`, "giu"), "⟦d75⟧");
  s = s.replace(new RegExp(`${B0}(\\d+(?:[.,]\\d+)?|an?|one|two|three|four|five|six|seven|eight|ek|do|teen|char|panch|ایک|دو|تین|چار|پانچ)\\s*${U}${B1}`, "giu"), (_, n, u) => {
    const v = /^\d/.test(n) ? Number(n.replace(",", ".")) : /^an?$/.test(n) ? 1 : wn(n) || 1;
    return `⟦d${Math.round(v * unitMin(u))}⟧`;
  });
  // "1 hour and 30 minutes" -> one duration
  return s.replace(/⟦d(\d+)⟧\s*(?:and\s+|aur\s+|,\s*)?⟦d(\d+)⟧/g, (_, a, b) => `⟦d${Number(a) + Number(b)}⟧`);
}

/** Numbers that are not clock times (rakat, pages, headcounts...). */
export function maskCounts(s: string): string {
  return s.replace(new RegExp(`${B0}\\d+\\s*(?:rakat|rakaat|rak'?ah|rakah|rakats|pages?|ayah|ayat|juz|para|siparah|ruku|kids|children|people|times|students|classes|lectures|sessions)${B1}`, "giu"), " ⟦n⟧ ").replace(new RegExp(`${B0}(?:day|roza|ramadan|ramzan)\\s+\\d+${B1}`, "giu"), " ⟦n⟧ ");
}

export type DayPart = "morning" | "afternoon" | "evening" | "night";
export interface TimeTok {
  h: number;
  m: number;
  mer: "am" | "pm" | null;
  dp: DayPart | null;
  /** 24-hour style, "04:30", "16:30", "0430": no am/pm guessing needed */
  hard: boolean;
  /** the exact word: midnight / noon */
  fixed?: number;
}

const DP_WORDS = "morning|subah|subha|sabah|صبح|afternoon|dopahar|dopehar|dupahar|دوپہر|evening|shaam|sham|شام|night|tonight|raat|rat|رات";
const dpOf = (w: string): DayPart => (/^(morning|subah|subha|sabah|صبح)$/.test(w) ? "morning" : /^(afternoon|dopahar|dopehar|dupahar|دوپہر)$/.test(w) ? "afternoon" : /^(evening|shaam|sham|شام)$/.test(w) ? "evening" : "night");
const PREP_BEFORE = /(?:^|[\s(,])(?:at|by|till|until|til|around|about|from|after|before|since|upto|near)\s*$|@\s*$/;
const CONN = "(?:to|se|till|until|til|tak|through|thru|-|–|—|سے|تک|تا)";
const TIME_RE = new RegExp(
  String.raw`(?<![\d:.])(?<!⟦[A-Za-z,]*)(?:(noon|midday|midnight|آدھی رات)|(\d{3,4})(?!\d)|(\d{1,2})(?:\s*[:.]\s*([0-5]\d)|\s+([0-5]\d)(?![\d:]))?)(?:\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?![\p{L}]))?(?:\s*(baje|bje|bajay|بجے|o'?clock|oclock|hrs))?`,
  "giu",
);

/** Replaces each clock time in `s` with ⟦tN⟧ and returns the parsed times. */
export function extractTimes(s: string): { text: string; times: TimeTok[] } {
  const times: TimeTok[] = [];
  let out = "";
  let last = 0;
  for (const m of s.matchAll(TIME_RE)) {
    const idx = m.index!;
    const full = m[0];
    const end = idx + full.length;
    const before = s.slice(Math.max(0, idx - 16), idx);
    const after = s.slice(end, end + 16);
    const mer = m[6] ? (m[6].toLowerCase().startsWith("p") ? "pm" : "am") : null;
    const suffix = !!m[7];
    let tok: TimeTok | null = null;
    if (m[1]) {
      tok = { h: 0, m: 0, mer: null, dp: null, hard: true, fixed: /midnight|رات/.test(m[1]) ? 0 : 720 };
    } else {
      let h: number;
      let mm = 0;
      let accept = false;
      // "sleep 11", "dinner 7", "office 9 to 5": a bare number straight after an activity word is a clock time
      const lastWord = before.match(/([\p{L}'][\p{L}']*)\s*$/u)?.[1];
      const afterActivity = !!lastWord && !/^(quran|qur'an|koran|para|juz|page|pages|day|roza|ramadan|ramzan|class|room|number|no)$/.test(lastWord) && !!conceptOf(lastWord);
      const prep = PREP_BEFORE.test(before) || afterActivity;
      const rightOfRange = new RegExp(String.raw`(?:\d|⟦t\d+⟧|baje|bje|am|pm|بجے)\s*${CONN}\s*$`).test(before);
      const leftOfRange = new RegExp(String.raw`^\s*(?:baje|bje|بجے)?\s*${CONN}\s*(?:(?:${DP_WORDS})\s*)?(?:\d|⟦t\d+⟧|noon|midnight)`, "u").test(after);
      if (m[2]) {
        h = Number(m[2].slice(0, -2));
        mm = Number(m[2].slice(-2));
        accept = !!mer || prep;
      } else {
        h = Number(m[3]);
        if (m[4] || m[5]) {
          mm = Number(m[4] ?? m[5]);
          accept = !!m[4] || !!mer || suffix || prep || rightOfRange || leftOfRange;
        } else accept = !!mer || suffix || prep || rightOfRange || leftOfRange;
      }
      if (!accept || h > 24 || (h === 24 && mm > 0) || mm > 59 || (mer && (h < 1 || h > 12))) {
        out += s.slice(last, end);
        last = end;
        continue;
      }
      const lead0 = /^0\d/.test(m[2] ?? m[3] ?? "") && !mer;
      let dp: DayPart | null = null;
      const b = before.match(new RegExp(`(${DP_WORDS})\\s*(?:ko|at|ka|ke|ki|mein|me|in the|in)?\\s*(?:at|about|around)?\\s*$`, "u"));
      const a = after.match(new RegExp(`^\\s*(?:in the|at|ko|ki|ka)?\\s*(${DP_WORDS})`, "u"));
      if (!mer && (b || a)) dp = dpOf((b ?? a)![1]);
      tok = { h: h === 24 ? 0 : h, m: mm, mer, dp, hard: h === 0 || h >= 13 || lead0 };
    }
    out += s.slice(last, idx) + `⟦t${times.length}⟧`;
    last = end;
    times.push(tok);
  }
  return { text: out + s.slice(last), times };
}

/** Candidate minutes-of-day for a clock reading. */
export function candidates(t: TimeTok): number[] {
  if (t.fixed !== undefined) return [t.fixed];
  const base = (t.h % 24) * 60 + t.m;
  if (t.hard && !t.mer) return [base];
  if (t.mer) return [(t.h % 12) * 60 + (t.mer === "pm" ? 720 : 0) + t.m];
  const h12 = t.h % 12;
  if (t.dp) {
    const h = t.h;
    let hh: number;
    if (t.dp === "morning") hh = h === 12 ? 0 : h;
    else if (t.dp === "afternoon") hh = h === 12 ? 12 : h >= 8 && h <= 11 ? h : h + 12;
    else if (t.dp === "evening") hh = h === 12 ? 12 : h + 12;
    else hh = h === 12 ? 0 : h >= 6 ? h + 12 : h; // night: 6-11 => pm, 12 => midnight, 1-5 => small hours
    return [(hh % 24) * 60 + t.m];
  }
  return [h12 * 60 + t.m, h12 * 60 + 720 + t.m];
}

/** Typical hours for the start/end of each activity: [from, to, penalty]; "to" may exceed 24 for windows crossing midnight. */
type Win = [number, number, number];
const PRIOR: Record<string, { start: Win[]; end?: Win[]; dur?: [number, number] }> = {
  sleep: { start: [[21, 26, 0], [12.5, 17, 1.5]], end: [[3, 10.5, 0], [13, 18, 1.5]], dur: [0.25, 13] },
  wake: { start: [[3, 11, 0], [11, 14, 1]] },
  tahajjud: { start: [[1.5, 5.5, 0], [0, 1.5, 0.5]], end: [[2, 5.5, 0]], dur: [0.1, 2.5] },
  sehri: { start: [[2.5, 6, 0]] },
  fajr: { start: [[3.5, 6.5, 0]] },
  sunrise: { start: [[5, 9, 0]] },
  dhuhr: { start: [[11.5, 14.5, 0]] },
  asr: { start: [[14.5, 18.5, 0]] },
  maghrib: { start: [[16, 20.5, 0]] },
  iftar: { start: [[16, 20.5, 0]] },
  isha: { start: [[19, 23.5, 0]] },
  taraweeh: { start: [[19.5, 24.5, 0]], end: [[20.5, 26, 0]], dur: [0.25, 3] },
  uni: { start: [[6.5, 16, 0]], end: [[8.5, 21, 0]], dur: [0.75, 10] },
  work: { start: [[6, 16, 0], [17, 24, 1.5]], end: [[9.5, 23, 0], [0, 8, 1.5]], dur: [2, 14] },
  business: { start: [[8, 16, 0]], end: [[12, 24, 0]], dur: [2, 14] },
  commute: { start: [[5.5, 10.5, 0], [13, 20, 0]], end: [[6, 11, 0], [13.5, 21, 0]], dur: [0.1, 3] },
  depart: { start: [[5.5, 10.5, 0], [13, 20, 0]], dur: [0.1, 3] },
  arrive: { start: [[6, 11, 0], [13, 21, 0]] },
  meal: { start: [[8, 22, 0], [4, 8, 0.5]], end: [[8, 22.5, 0], [4, 8, 0.5]], dur: [0.1, 2.5] },
  dinner: { start: [[18, 23.5, 0]], end: [[18, 24, 0]], dur: [0.1, 2.5] },
  lunch: { start: [[11, 15.5, 0]], end: [[11, 16, 0]], dur: [0.1, 2.5] },
  breakfast: { start: [[5, 10.5, 0]], end: [[5, 11, 0]], dur: [0.1, 2.5] },
  nap: { start: [[12, 18, 0], [21, 26, 1.5]], end: [[12.5, 19, 0], [3, 10.5, 1.5]], dur: [0.1, 3] },
  family: { start: [[8, 23, 0], [5, 8, 0.6]], end: [[8, 24, 0], [5, 8, 0.6]], dur: [0.25, 8] },
  gym: { start: [[7, 22.5, 0], [4.5, 7, 0.6]], end: [[7, 23.5, 0], [4.5, 7, 0.6]], dur: [0.1, 3] },
  busy: { start: [[7, 23, 0]], end: [[7, 23.5, 0]], dur: [0.1, 8] },
  quran: { start: [[3, 23.5, 0]], end: [[3, 24, 0]], dur: [0.1, 4] },
  custom: { start: [[7, 23.5, 0], [5, 7, 0.6]], end: [[7, 23.5, 0], [5, 7, 0.6]], dur: [0.1, 6] },
};
const priorOf = (k: string) => PRIOR[k] ?? PRIOR.custom;

function winCost(min: number, wins: Win[]): number {
  let best = 99;
  for (const [a, b, pen] of wins) {
    for (const off of [0, 24]) {
      const h = min / 60 + off;
      const d = h >= a && h <= b ? 0 : Math.min(Math.abs(h - a), Math.abs(h - b));
      best = Math.min(best, pen + d);
    }
  }
  return best;
}
const durCost = (kind: string, mins: number) => {
  const r = priorOf(kind).dur;
  if (!r) return 0;
  const h = mins / 60;
  return 3 * (h < r[0] ? r[0] - h : h > r[1] ? h - r[1] : 0);
};

/** Best (start, end) minutes for "X to Y" when am/pm is not given. */
export function resolveRange(kind: string, a: TimeTok, b: TimeTok): { s: number; e: number } {
  const p = priorOf(kind);
  let best: { s: number; e: number; cost: number } | null = null;
  for (const s of candidates(a)) {
    for (const e of candidates(b)) {
      const dur = (e - s + 1440) % 1440;
      if (dur === 0) continue;
      const cost = winCost(s, p.start) + winCost(e, p.end ?? p.start) + durCost(kind, dur) + 0.02 * (dur / 60);
      if (!best || cost < best.cost) best = { s, e, cost };
    }
  }
  if (!best) {
    const s = candidates(a)[0];
    return { s, e: (s + 60) % 1440 };
  }
  return { s: best.s, e: best.e };
}

/** Best minute for a single time. `cursor` is where the story has got to (keeps a sequence moving forward through the day). */
export function resolvePoint(kind: string, role: "start" | "end", t: TimeTok, cursor: number | null): number {
  const p = priorOf(kind);
  const wins = role === "end" ? p.end ?? p.start : p.start;
  let best = { m: candidates(t)[0], cost: Infinity };
  for (const c of candidates(t)) {
    const fwd = cursor === null ? 0 : ((c - cursor + 1440) % 1440) / 60;
    const cost = winCost(c, wins) + 0.25 * fwd;
    if (cost < best.cost) best = { m: c, cost };
  }
  return best.m;
}
