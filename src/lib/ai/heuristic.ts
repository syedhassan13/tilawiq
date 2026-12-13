import type { RoutineParse } from "./schema";
import { DAY_KEYS } from "./schema";
import { conceptOf, type Concept } from "./lexicon";
import { extractTimes, maskCounts, maskDurations, numWords, prep, resolvePoint, resolveRange, type TimeTok } from "./timeparse";

/**
 * Rule-based routine reader (used when no AI key is set, when the AI fails, and to double-check the AI).
 * It reads a day as a *story*: events in the order written ("I sleep at 12, woke at 4:30, tahajjud, sehri at 5, fajr at 5:40, uni 9 to 2"),
 * fixes am/pm from what each activity normally is, and works out end times from the next thing that happens.
 * Prayers, Sehri and Iftar are not blocks: the planner places them from the city's real times. They only help order the story.
 */
export interface PrayerCtx {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}
export const DEFAULT_CTX: PrayerCtx = { fajr: 300, sunrise: 380, dhuhr: 750, asr: 960, maghrib: 1080, isha: 1170 };

type BT = RoutineParse["routines"][number]["blocks"][number]["type"];
type Anchor = "sehri" | "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha" | "taraweeh";

const ANCHOR_CONCEPTS = new Set<Concept>(["sehri", "iftar", "maghrib", "fajr", "dhuhr", "asr", "isha", "taraweeh", "prayer", "sunrise"]);
const REL_ANCHORS = new Set<Concept>(["fajr", "dhuhr", "asr", "maghrib", "isha", "taraweeh", "sehri", "iftar", "sunrise", "tahajjud"]);
const PRIORITY: Concept[] = ["tahajjud", "sehri", "iftar", "maghrib", "fajr", "dhuhr", "asr", "isha", "taraweeh", "quran", "sleep", "wake", "depart", "arrive", "commute", "gym", "meal", "uni", "business", "work", "family", "busy", "sunrise", "off", "prayer"];
const BLOCK_OF: Partial<Record<Concept, BT>> = { sleep: "sleep", work: "work", uni: "uni", business: "business", commute: "commute", depart: "commute", meal: "meal", family: "family", gym: "custom", busy: "busy", tahajjud: "custom" };
/** Things about the person rather than a job or class: they belong to every day-group. (Prayers and Sehri/Iftar only help order the story.) */
const PERSONAL = new Set<Concept | "custom">(["sleep", "wake", "tahajjud", "meal", "family", "gym", "busy", "custom", "sehri", "iftar", "maghrib", "fajr", "dhuhr", "asr", "isha", "taraweeh", "prayer", "sunrise", "quran", "off"]);
const CLASS_OF = (c: Concept): string => (c === "uni" || c === "work" || c === "business" ? "workish" : c === "depart" || c === "arrive" || c === "commute" ? "travel" : c);

const DEF_MIN: Partial<Record<Concept | "custom", number>> = { sleep: 420, work: 480, uni: 240, business: 480, commute: 45, depart: 45, meal: 30, family: 90, busy: 60, custom: 60, gym: 60, tahajjud: 30 };
const MAX_MIN: Partial<Record<Concept | "custom", number>> = { sleep: 840, work: 840, uni: 600, business: 840, commute: 180, depart: 180, meal: 150, family: 480, busy: 480, custom: 480, gym: 180, tahajjud: 150 };
const AFTER_OFF: Record<string, number> = { fajr: 15, dhuhr: 15, asr: 15, maghrib: 35, iftar: 35, isha: 15, taraweeh: 100, sehri: 30, sunrise: 10, tahajjud: 30 };

const B0 = "(?<![\\p{L}\\p{N}])";
const B1 = "(?![\\p{L}\\p{N}])";
const DAY_WORDS: [number, string][] = [
  [1, "monday|mon|peer|pir|somwar|پیر"],
  [2, "tuesday|tue|tues|mangal|mangl|منگل"],
  [3, "wednesday|wed|budh|بدھ"],
  [4, "thursday|thu|thur|thurs|jumeraat|jumerat|جمعرات"],
  [5, "friday|fri|juma|jumma|jumaa|jumah|جمعہ"],
  [6, "saturday|sat|ہفتہ"],
  [0, "sunday|sun|itwar|itwaar|ittwar|اتوار"],
];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DKEY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DNUM = (k: string) => DKEY.indexOf(k);
const dayList = (s: string) => s.split("_").map(DNUM);
const range = (a: number, b: number) => {
  const out: number[] = [];
  for (let i = WEEK.indexOf(a); ; i = (i + 1) % 7) {
    out.push(WEEK[i]);
    if (WEEK[i] === b) break;
  }
  return out;
};

/** Day words become ⟦D1,2⟧ tokens; "mon and wed", "mon-fri", "weekends" and "every day" each collapse into one token. */
function markDays(s: string): string {
  for (const [d, words] of DAY_WORDS) s = s.replace(new RegExp(`${B0}(?:${words})s?${B1}`, "giu"), ` ⟦D${DKEY[d]}⟧ `);
  const link = String.raw`\s*(?:-|–|—|to|se|till|through|thru|tak|تا)\s*`;
  const merge = () => {
    for (let n = 0; n < 8; n++) {
      const before = s;
      s = s.replace(new RegExp(String.raw`⟦D([a-z]{3})⟧${link}⟦D([a-z]{3})⟧`, "g"), (_, a, b) => `⟦D${range(DNUM(a), DNUM(b)).map((d) => DKEY[d]).join("_")}⟧`);
      s = s.replace(new RegExp(String.raw`⟦D([a-z_]+)⟧\s*(?:,|&|\/|\+|and|aur|or|اور)?\s*⟦D([a-z_]+)⟧`, "g"), (_, a, b) => `⟦D${[...new Set([...a.split("_"), ...b.split("_")])].join("_")}⟧`);
      if (s === before) break;
    }
  };
  merge();
  // group words come last so their day tokens are not re-read as day names
  s = s.replace(new RegExp(`${B0}(?:weekdays?|week\\s+days?|working\\s+days?)${B1}`, "giu"), " ⟦Dmon_tue_wed_thu_fri⟧ ");
  s = s.replace(new RegExp(`${B0}(?:weekends?|week\\s+ends?|ویک اینڈ)${B1}`, "giu"), " ⟦Dsat_sun⟧ ");
  s = s.replace(new RegExp(`${B0}(?:daily|everyday|every\\s+day|each\\s+day|all\\s+days?|har\\s+roz|rozana|roz|روزانہ|ہر روز)${B1}`, "giu"), " ⟦Dmon_tue_wed_thu_fri_sat_sun⟧ ");
  merge();
  return s;
}

const CONNECT = /\s+(?:and then|and|then|than|after that|afterwards|next|later|phir|fir|pher|uske baad|iske baad|uskay baad|baad mein|aur|plus|also|but|lekin|magar|followed by)\s+|\s*[&+]\s*|\s+(?:اور|پھر|لیکن)\s+/g;

interface Unit {
  kind: "range" | "point" | "end";
  a: number;
  b?: number;
  at: number;
  end: number;
}
const DPW = "morning|subah|subha|sabah|صبح|afternoon|dopahar|dopehar|dupahar|دوپہر|evening|shaam|sham|شام|night|tonight|raat|rat|رات";
const RANGE_CONN = new RegExp(String.raw`^\s*(?:baje|bje|بجے)?\s*(?:to|se|till|until|til|tak|through|thru|-|–|—|سے|تک|تا)\s*(?:from\s*)?(?:(?:${DPW})\s*)?$`, "u");
function unitsOf(text: string): Unit[] {
  const toks = [...text.matchAll(/⟦t(\d+)⟧/g)].map((m) => ({ i: Number(m[1]), at: m.index!, end: m.index! + m[0].length }));
  const out: Unit[] = [];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    const nx = toks[k + 1];
    if (nx && RANGE_CONN.test(text.slice(t.end, nx.at))) {
      out.push({ kind: "range", a: t.i, b: nx.i, at: t.at, end: nx.end });
      k++;
      continue;
    }
    const prev = text.slice(0, t.at).match(/([\p{L}]+)\s*$/u)?.[1] ?? "";
    const next = text.slice(t.end).match(/^\s*(?:baje|bje|بجے)?\s*([\p{L}]+)/u)?.[1] ?? "";
    out.push({ kind: /^(till|until|til|by|before|upto)$/.test(prev) || /^(tak|تک)$/.test(next) ? "end" : "point", a: t.i, at: t.at, end: t.end });
  }
  return out;
}

const STOP = new Set(
  "i im i'm me my the a an to at in on for of and then go going goes went do did have has had am is are will usually also around about from till until by after before daily time ko ka ki ke mai main mein me hun hoon hu hai se tak baje bje phir aur jata jati jaata jaati karta karti krta krti karna kar ho hota hoti raha rahi ye woh yeh is us wala wali ok just like approx pm am d t n with from near pe par ko ja jana start starts started begin begins shuru end ends ended finish finishes finished khatam morning evening night afternoon tonight subah sabah shaam sham raat rat dopahar two jobs".split(" "),
);
const words = (t: string) => [...t.replace(/⟦[^⟧]*⟧/g, " ").matchAll(/[\p{L}\p{M}'][\p{L}\p{M}']*/gu)].map((m) => ({ w: m[0], i: m.index! }));

interface Rel {
  when: "after" | "before" | "till" | "at";
  anchor: Concept;
}
interface RawEv {
  c: Concept | "custom";
  label?: string;
  unit?: Unit;
  tA?: TimeTok;
  tB?: TimeTok;
  dur?: number;
  rel?: Rel;
  days?: number[];
  sent: number;
  relOnly?: boolean;
  src: string;
}
interface Ev extends RawEv {
  s?: number;
  e?: number;
  assumed?: boolean;
  inferred?: boolean;
  userMin?: number;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function findRel(ws: { w: string; i: number }[]): { rel?: Rel; skip: Set<number> } {
  const skip = new Set<number>();
  let rel: Rel | undefined;
  for (let k = 0; k < ws.length; k++) {
    const c = conceptOf(ws[k].w);
    if (!c || !REL_ANCHORS.has(c)) continue;
    let p = k - 1;
    while (p >= 0 && /^(the|my|our)$/.test(ws[p].w)) p--;
    const prev = ws[p]?.w;
    const n1 = ws[k + 1]?.w;
    const n2 = ws[k + 2]?.w;
    let when: Rel["when"] | null = null;
    let used = [k];
    if (prev && /^(after|before|at|during|around|near|since|till|until|by|til)$/.test(prev)) {
      when = prev === "after" || prev === "since" ? "after" : prev === "before" ? "before" : /^(till|until|til|by)$/.test(prev) ? "till" : "at";
      used = [p, k];
    } else if (n1 && /^(ke|k|ki|se|say|ka|کے|سے)$/.test(n1) && n2 && /^(baad|bad|baa'd|بعد)$/.test(n2)) {
      when = "after";
      used = [k, k + 1, k + 2];
    } else if (n1 && /^(se|say|k|ke|سے)$/.test(n1) && n2 && /^(pehle|pehlay|pahle|pahlay|pehley|پہلے)$/.test(n2)) {
      when = "before";
      used = [k, k + 1, k + 2];
    } else if (n1 && /^(ke|k|کے)$/.test(n1) && n2 && /^(waqt|time|وقت)$/.test(n2)) {
      when = "at";
      used = [k, k + 1, k + 2];
    }
    if (when && !rel) {
      rel = { when, anchor: c };
      used.forEach((u) => skip.add(u));
    }
  }
  return { rel, skip };
}

/** One piece of text (one event) -> events. */
function eventsOf(seg: string, days: number[] | undefined, sent: number): RawEv[] {
  const us = unitsOf(seg);
  const durM = seg.match(/⟦d(\d+)⟧/);
  const dur = durM ? Number(durM[1]) : undefined;
  const ws = words(seg);
  const { rel, skip } = findRel(ws);
  const cs: { c: Concept; w: string; k: number }[] = [];
  ws.forEach((x, k) => {
    if (skip.has(k)) return;
    const c = conceptOf(x.w);
    if (c) cs.push({ c, w: x.w, k });
  });
  const hasName = cs.some((x) => x.c !== "prayer");
  const base = { days, sent, src: seg, dur, rel: rel as Rel | undefined };
  let unit = us[0];
  // "classes end at 2": the single time is an end, not a start
  if (unit && unit.kind === "point" && ws.some((x) => /^(end|ends|ended|finish|finishes|finished|khatam)$/.test(x.w))) unit = { ...unit, kind: "end" };
  const heads = cs.filter((x) => x.c !== "prayer" && !(x.c === "meal" && cs.some((y) => y.c === "sehri" || y.c === "iftar")) && x.c !== "off");

  if (!unit && !rel && heads.length >= 2) {
    // several things listed with no times ("I go for fajr, pray tahajjud, go to uni/job"): one event per kind of activity, in order
    const out: RawEv[] = [];
    let lastClass = "";
    for (const h of heads) {
      const cls = CLASS_OF(h.c);
      if (cls === lastClass) continue;
      lastClass = cls;
      out.push(...eventsOf(h.w, days, sent));
    }
    return out;
  }
  if (!unit && rel && !hasName) return [{ ...base, c: "prayer", relOnly: true }]; // "...and before iftar": carries on from the previous activity
  let c: Concept | "custom" | null = null;
  for (const p of PRIORITY) if (cs.some((x) => x.c === p)) {
    c = p;
    break;
  }
  if (!c && !hasName) {
    const label = ws.map((x) => x.w).filter((w) => !STOP.has(w) && w.length > 1).slice(0, 3).join(" ");
    if (unit && !label) return [{ ...base, c: "prayer", relOnly: true, ...unitFields(unit) }]; // "...and 2 to 6": carries on from the previous activity
    if (!unit) return [];
    c = "custom";
    return [{ ...base, c, label: cap(label.slice(0, 30)), ...unitFields(unit) }];
  }
  if (!c) c = "prayer";
  if (c === "off") return [];
  if (!unit && !rel && ANCHOR_CONCEPTS.has(c)) return [{ ...base, c }]; // a mention of fajr/sehri with no time: only a note
  let label: string | undefined;
  const head = cs.find((x) => x.c === c)?.w ?? "";
  if (c === "tahajjud") label = "Tahajjud";
  else if (c === "gym") label = cap(head === "workout" ? "Workout" : head === "gym" || head === "جم" ? "Gym" : head.slice(0, 20));
  else if (c === "meal" && /^(lunch|dinner|breakfast|snack|tea|chai|nashta|nashtah)$/.test(head)) label = cap(head === "chai" ? "Tea" : head === "nashta" || head === "nashtah" ? "Breakfast" : head);
  else if (c === "busy" && /^[a-z]/.test(head)) label = cap(head);
  else if (c === "sleep" && /^(nap|napping|naps|siesta|qailula|qaylula|قیلولہ)$/.test(head)) label = "Nap";
  else if (c === "sleep" && /^(rest|resting|aram|آرام)$/.test(head)) label = "Rest";
  if (!unit && !rel && !(c in BLOCK_OF) && c !== "wake" && c !== "arrive" && c !== "quran") return [];
  return [{ ...base, c, label, ...(unit ? unitFields(unit) : {}) }];
}
let tokStore: TimeTok[] = [];
function unitFields(u: Unit): Pick<RawEv, "unit" | "tA" | "tB"> {
  return { unit: u, tA: tokStore[u.a], tB: u.b !== undefined ? tokStore[u.b] : undefined };
}

/** Clause -> segments. "at 5 I eat sehri at 5 40 pray fajr" (time first) and "sleep at 12 wake at 4 30" (activity first) both split cleanly. */
function segments(text: string): string[] {
  const us = unitsOf(text);
  if (us.length <= 1) return [text];
  const hasConcept = (t: string) => words(t).some((x) => conceptOf(x.w));
  const lead = text.slice(0, us[0].at).replace(/\b(?:at|from|by|till|until|then|around|about|after|before)\s*$/u, "");
  const timeFirst = !hasConcept(lead);
  const cuts: number[] = [];
  if (timeFirst) {
    for (let k = 1; k < us.length; k++) {
      const left = text.slice(us[k - 1].end, us[k].at);
      const m = left.match(/\s*(?:at|from|by|till|until|around|about|after|before)\s*$/);
      cuts.push(us[k].at - (m ? m[0].length : 0));
    }
  } else {
    for (let k = 0; k < us.length; k++) {
      let end = us[k].end;
      const tail = text.slice(end).match(/^(\s*(?:baje|bje|بجے|tak|تک|midnight|noon)?\s*(?:for\s+)?⟦d\d+⟧)|^(\s*(?:baje|bje|بجے|tak|تک))/);
      if (tail) end += tail[0].length;
      if (k < us.length - 1 || text.slice(end).trim()) cuts.push(end);
    }
  }
  const parts: string[] = [];
  let prev = 0;
  for (const c of [...new Set(cuts)].sort((a, b) => a - b)) {
    if (c > prev) parts.push(text.slice(prev, c));
    prev = Math.max(prev, c);
  }
  parts.push(text.slice(prev));
  // a piece with no activity (and no time) belongs to its neighbour ("... for 2 hours", "... daily")
  const out: string[] = [];
  for (const p of parts) {
    if (!p.trim()) continue;
    const named = hasConcept(p) || unitsOf(p).length > 0 && timeFirst;
    if (!named && out.length) out[out.length - 1] += " " + p;
    else out.push(p);
  }
  return out;
}

export function heuristicParse(raw: string, ctxIn?: Partial<PrayerCtx>): RoutineParse {
  const ctx: PrayerCtx = { ...DEFAULT_CTX, ...ctxIn };
  const ctxGiven = !!ctxIn && Object.keys(ctxIn).length > 0;
  let text = prep(raw);
  const rakat = /(\d{1,2})\s*(?:rakat|rakaat|raka'?at|rak'?ah|rakah|rakats)/.exec(text)?.[1];
  text = maskCounts(numWords(maskDurations(text)));
  text = markDays(text);
  const ex = extractTimes(text);
  text = ex.text;
  tokStore = ex.times;

  const questions: string[] = [];
  const notes: string[] = [];
  const evs: RawEv[] = [];
  const sentences = text.split(/[.;!?\n]+|[:]\s+/).map((x) => x.trim()).filter(Boolean);
  sentences.forEach((sentence, si) => {
    // a sentence that opens with day words ("On weekdays: ...", "mon-fri ...") applies them to everything in it
    const head = sentence.match(/^(?:(?:on|during|in|for|har|every|if|when)\s+)?(?:⟦D([a-z_]+)⟧)/);
    const headDays = head ? dayList(head[1]) : undefined;
    for (const clause of sentence.split(/\s*[,،]\s*/).flatMap((c) => c.split(CONNECT))) {
      if (!clause?.trim()) continue;
      let own: number[] | undefined;
      const stripped = clause.replace(/⟦D([a-z_]+)⟧/g, (_, d: string) => {
        own = [...new Set([...(own ?? []), ...dayList(d)])];
        return " ";
      });
      for (const seg of segments(stripped))
        for (const ev of eventsOf(seg, own ?? headDays, si)) {
          if (!ev.relOnly) evs.push(ev);
          else {
            const prev = [...evs].reverse().find((x) => (x.sent === si || (ev.unit && x.sent === si - 1)) && !ANCHOR_CONCEPTS.has(x.c as Concept));
            if (!prev) continue;
            if (ev.unit && prev.unit && ev.unit.kind === "point" && prev.unit.kind === "end") {
              // "uni until 2, starts at 9": one block from 9 to 2
              prev.tB = prev.tA;
              prev.tA = ev.tA;
              prev.unit = { ...prev.unit, kind: "range" };
            } else if (ev.unit && prev.unit && ev.unit.kind === "end" && prev.unit.kind === "point") {
              prev.tB = ev.tA;
              prev.unit = { ...prev.unit, kind: "range" };
            } else evs.push({ ...prev, rel: ev.rel, unit: ev.unit, tA: ev.tA, tB: ev.tB, dur: ev.dur ?? (ev.unit ? undefined : prev.dur), days: ev.days ?? prev.days });
          }
        }
    }
  });

  const hasTaraweeh = /taraweeh|tarawih|taraveeh|traweeh|taravi|تراویح/.test(text) || evs.some((e) => e.c === "taraweeh");
  const anchorMin = (a: Concept): number => {
    switch (a) {
      case "fajr": return ctx.fajr;
      case "sunrise": return ctx.sunrise;
      case "dhuhr": return ctx.dhuhr;
      case "asr": return ctx.asr;
      case "maghrib": case "iftar": return ctx.maghrib;
      case "isha": return ctx.isha;
      case "taraweeh": return ctx.isha + 25;
      case "sehri": return ctx.fajr - 40;
      case "tahajjud": return ctx.fajr - 90;
      default: return 720;
    }
  };
  const kindKey = (ev: RawEv) => {
    const c = ev.c;
    if (c === "prayer" || c === "off") return "custom";
    const l = ev.label?.toLowerCase();
    if (c === "meal" && (l === "dinner" || l === "lunch" || l === "breakfast")) return l;
    if (c === "sleep" && (l === "nap" || l === "rest")) return "nap";
    return c;
  };

  // 1) fix the clock times, walking the story in order
  let cursor: number | null = null;
  // "roz"/"daily" on a personal thing just means "as usual": it must not split the day-groups
  const E: Ev[] = evs.map((r) => ({ ...r, days: r.days && r.days.length === 7 && PERSONAL.has(r.c as Concept) ? undefined : r.days }));
  for (const ev of E) {
    const k = kindKey(ev);
    if (ev.unit && ev.tA) {
      if (ev.unit.kind === "range" && ev.tB) {
        const r = resolveRange(k, ev.tA, ev.tB);
        ev.s = r.s;
        ev.e = r.e;
        ev.userMin = r.s;
      } else if (ev.unit.kind === "end") {
        ev.e = resolvePoint(k, "end", ev.tA, cursor);
        // "after fajr I sleep till 8": the start comes from the prayer
        if (ev.rel?.when === "after") ev.s = (anchorMin(ev.rel.anchor) + (AFTER_OFF[ev.rel.anchor] ?? 15)) % 1440;
        if (ev.dur) ev.s = (ev.e - ev.dur + 1440) % 1440;
      } else {
        ev.s = resolvePoint(k, "start", ev.tA, cursor);
        ev.userMin = ev.s;
        if (ev.dur && BLOCK_OF[ev.c as Concept]) ev.e = (ev.s + ev.dur) % 1440;
      }
    } else if (ev.rel) {
      const a = anchorMin(ev.rel.anchor);
      const d = ev.dur ?? DEF_MIN[ev.c] ?? 45;
      if (ev.rel.when === "after") ev.s = (a + (AFTER_OFF[ev.rel.anchor] ?? 15)) % 1440;
      else if (ev.rel.when === "at") ev.s = a % 1440;
      else if (ev.rel.when === "till") {
        ev.e = a % 1440;
        ev.s = (a - d + 1440) % 1440;
        ev.inferred = true;
      } else {
        ev.e = (a - 10 + 1440) % 1440;
        ev.s = (ev.e - d + 1440) % 1440;
      }
      if (ev.rel.when === "after" || ev.rel.when === "at") if (BLOCK_OF[ev.c as Concept]) ev.e = (ev.s + d) % 1440;
    }
    if (ev.e !== undefined) cursor = ev.e;
    else if (ev.s !== undefined) cursor = ev.s;
  }

  // 2) reading preferences ("I read Quran after Fajr / at 9pm")
  const readingPrefs: NonNullable<NonNullable<RoutineParse["preferences"]>["readingPrefs"]> = [];
  const preferredSlots = new Set<"after_fajr" | "before_iftar" | "after_taraweeh">();
  const ANCH_NAME = (a: Concept): Anchor | undefined => (a === "iftar" ? "maghrib" : (["sehri", "fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha", "taraweeh"] as string[]).includes(a) ? (a as Anchor) : undefined);
  for (const ev of E) {
    if (ev.c !== "quran") continue;
    const minutes = Math.min(240, Math.max(10, ev.dur ?? (ev.s !== undefined && ev.e !== undefined ? (ev.e - ev.s + 1440) % 1440 : 45)));
    if (ev.rel && (ev.rel.when === "after" || ev.rel.when === "before")) {
      const an = ANCH_NAME(ev.rel.anchor);
      if (an) {
        readingPrefs.push({ when: ev.rel.when, anchor: an, minutes });
        if (ev.rel.when === "after" && an === "fajr") preferredSlots.add("after_fajr");
        if (ev.rel.when === "before" && an === "maghrib") preferredSlots.add("before_iftar");
        if (ev.rel.when === "after" && an === "taraweeh") preferredSlots.add("after_taraweeh");
      }
    } else if (ev.s !== undefined) {
      const hh = String(Math.floor(ev.s / 60)).padStart(2, "0");
      readingPrefs.push({ when: "exact", time: `${hh}:${String(ev.s % 60).padStart(2, "0")}`, minutes });
    }
  }

  // 3) group by days. Personal things (sleep, wake...) belong to every group; work-like things default to Mon-Fri.
  const dayKey = (d: number[]) => [...d].sort((a, b) => a - b).join(",");
  const buckets = new Map<string, { days: number[]; evs: Ev[] }>();
  const bucket = (d: number[]) => {
    const k = dayKey(d);
    if (!buckets.has(k)) buckets.set(k, { days: [...d].sort((a, b) => a - b), evs: [] });
    return buckets.get(k)!;
  };
  const defaultWork = E.some((e) => !e.days && !PERSONAL.has(e.c as Concept) && BLOCK_OF[e.c as Concept]);
  for (const ev of E) if (ev.days) bucket(ev.days);
  if (defaultWork) bucket([1, 2, 3, 4, 5]);
  const allDays = [0, 1, 2, 3, 4, 5, 6];
  const personalDefaults = E.some((e) => !e.days && PERSONAL.has(e.c as Concept));
  if (!buckets.size && E.some((e) => BLOCK_OF[e.c as Concept] || e.c === "wake")) bucket(allDays);
  const covered = new Set([...buckets.values()].flatMap((b) => b.days));
  let leftover: number[] = allDays.filter((d) => !covered.has(d));
  if (!buckets.size) leftover = [];
  // the other days get the personal things too (sleep, wake...), but only if the person actually gave them a time
  const personalTimed = E.some((e) => !e.days && PERSONAL.has(e.c as Concept) && e.userMin !== undefined);
  if (buckets.size && leftover.length && personalDefaults && personalTimed) bucket(leftover);
  for (const b of buckets.values()) {
    for (const ev of E) {
      const mine = ev.days ? dayKey(ev.days) === dayKey(b.days) : PERSONAL.has(ev.c as Concept) || ev.c === "arrive" ? true : dayKey(b.days) === "1,2,3,4,5";
      if (mine) b.evs.push({ ...ev });
    }
  }

  // 4) turn each group's events into blocks
  const routines: RoutineParse["routines"] = [];
  let assumedCount = 0;
  let timedCount = 0;
  let tahajjudAssumed = false;
  const assumedNames = new Set<string>();
  const inferredNames = new Set<string>();
  const noSleepDays: string[] = [];
  const dayLabel = (days: number[]) => {
    const order = WEEK.filter((d) => days.includes(d));
    if (order.length === 7) return "every day";
    const runs: number[][] = [];
    for (const d of order) {
      const last = runs[runs.length - 1];
      if (last && WEEK.indexOf(d) === WEEK.indexOf(last[last.length - 1]) + 1) last.push(d);
      else runs.push([d]);
    }
    const n = (d: number) => cap(DKEY[d]);
    return runs.map((r) => (r.length >= 3 ? `${n(r[0])}–${n(r[r.length - 1])}` : r.map(n).join("/"))).join(", ");
  };
  const NAMES: Record<string, string> = { uni: "University", work: "Job", business: "Business", commute: "Commute", family: "Family", sleep: "My day", meal: "My day", busy: "My day", custom: "My day" };
  const fmt = (m: number) => `${String(Math.floor((((m % 1440) + 1440) % 1440) / 60)).padStart(2, "0")}:${String((((m % 1440) + 1440) % 1440) % 60).padStart(2, "0")}`;
  const clock = (m: number) => {
    const t = ((m % 1440) + 1440) % 1440;
    const h = Math.floor(t / 60);
    return `${((h + 11) % 12) + 1}:${String(t % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  };

  for (const b of buckets.values()) {
    const evl = b.evs;
    const tm = (x: Ev) => x.e ?? x.s;
    const nextStart = (from: number, max: number, self: Ev): number | null => {
      let best: number | null = null;
      for (const x of evl) {
        if (x === self || x.s === undefined || x.c === "quran") continue;
        const d = (x.s - from + 1440) % 1440;
        if (d >= 5 && d <= max && (best === null || d < best)) best = d;
      }
      return best === null ? null : (from + best) % 1440;
    };
    const prevEnd = (to: number, max: number, self: Ev): number | null => {
      let best: number | null = null;
      for (const x of evl) {
        if (x === self || x.s === undefined || x.c === "quran") continue;
        const t = tm(x)!;
        const d = (to - t + 1440) % 1440;
        if (d >= 5 && d <= max && (best === null || d < best)) best = d;
      }
      return best === null ? null : (to - best + 1440) % 1440;
    };
    // pass A: events that have at least one time
    for (const ev of evl) {
      if (!BLOCK_OF[ev.c as Concept] && ev.c !== "custom") continue;
      const max = MAX_MIN[ev.c] ?? 480;
      const def = ev.dur ?? DEF_MIN[ev.c] ?? 60;
      if (ev.s !== undefined && ev.e === undefined) {
        const n = ev.dur ? null : nextStart(ev.s, max, ev);
        ev.e = n ?? (ev.s + def) % 1440;
        if (n === null && !ev.dur) ev.assumed = true;
      } else if (ev.s === undefined && ev.e !== undefined) {
        const p = prevEnd(ev.e, max, ev);
        ev.s = p ?? (ev.e - def + 1440) % 1440;
        if (p === null) ev.assumed = true;
      }
    }
    // pass B: events with no time at all. Neighbours in the story decide: what just happened before, what happens next.
    const isBlock = (x: Ev) => !!BLOCK_OF[x.c as Concept] || x.c === "custom";
    const place = (run: Ev[], p?: Ev, n?: Ev) => {
      const rest: Ev[] = [];
      for (const it of run) {
        const def = it.dur ?? DEF_MIN[it.c] ?? 60;
        if (it.c === "uni" || it.c === "work" || it.c === "business") {
          const gap = p && n ? (n.s! - tm(p)! + 1440) % 1440 : 0;
          if (p && n && run.length === 1 && gap >= 60 && gap <= (MAX_MIN[it.c] ?? 480)) {
            it.s = tm(p)!;
            it.e = n.s!;
            it.inferred = true;
          } else {
            const d = it.c === "uni" ? [540, 840] : it.c === "work" ? [540, 1020] : [600, 1080];
            it.s = d[0];
            it.e = d[1];
            it.assumed = true;
          }
        } else if (it.c === "commute" || it.c === "depart") {
          if (n && n.s !== undefined) {
            it.e = n.s;
            it.s = (n.s - def + 1440) % 1440;
            it.inferred = true;
          } else {
            it.s = 480;
            it.e = (480 + def) % 1440;
            it.assumed = true;
          }
        } else rest.push(it);
      }
      if (!rest.length) return;
      const defOf = (it: Ev) => it.dur ?? DEF_MIN[it.c] ?? 60;
      const total = rest.reduce((a, it) => a + defOf(it), 0);
      const seq = (start: number, scale: number) => {
        let t = start;
        for (const it of rest) {
          const d = Math.max(10, Math.round(defOf(it) * scale));
          it.s = t % 1440;
          it.e = (t + d) % 1440;
          it.inferred = true;
          t += d;
        }
      };
      if (p && n) {
        const gap = (n.s! - tm(p)! + 1440) % 1440;
        if (rest.length === 1 && gap >= 10 && gap <= (MAX_MIN[rest[0].c] ?? 480)) {
          rest[0].s = tm(p)!;
          rest[0].e = n.s!;
          rest[0].inferred = true;
        } else seq(tm(p)!, gap >= 10 ? Math.min(1, gap / total) : 1);
      } else if (p) seq(tm(p)!, 1);
      else if (n) {
        let t = n.s!;
        for (const it of [...rest].reverse()) {
          it.e = t % 1440;
          it.s = (t - defOf(it) + 1440) % 1440;
          it.inferred = true;
          t = it.s;
        }
      } else if (rest[0].c === "tahajjud") {
        seq((ctx.fajr - 90 + 1440) % 1440, 1);
        rest.forEach((it) => (it.assumed = true));
      } else for (const it of rest) notes.push(`I saw “${it.label ?? it.c}” but no time for it, so I left it out.`);
    };
    for (let i = 0; i < evl.length; ) {
      if (!isBlock(evl[i]) || evl[i].s !== undefined) {
        i++;
        continue;
      }
      let j = i;
      while (j < evl.length && isBlock(evl[j]) && evl[j].s === undefined) j++;
      const pv = [...evl.slice(0, i)].reverse().find((x) => x.s !== undefined && x.c !== "quran");
      const nx = evl.slice(j).find((x) => x.s !== undefined && x.c !== "quran");
      place(evl.slice(i, j), pv, nx);
      i = j;
    }

    const raw = evl
      .filter((x) => (BLOCK_OF[x.c as Concept] || x.c === "custom") && x.s !== undefined && x.e !== undefined && x.s !== x.e)
      .map((x) => ({ ev: x, type: (BLOCK_OF[x.c as Concept] ?? "custom") as BT, s: x.s!, e: x.e!, label: x.label }));
    const len = (x: { s: number; e: number }) => (x.e - x.s + 1440) % 1440;
    const overlap = (a: { s: number; e: number }, c: { s: number; e: number }) => {
      for (const off of [-1440, 0, 1440]) if (a.s < c.e + off + (c.e < c.s ? 1440 : 0) && c.s + off < a.e + (a.e < a.s ? 1440 : 0)) return true;
      return false;
    };
    const kept = raw.filter((x) => !x.ev.assumed || !raw.some((y) => y !== x && !y.ev.assumed && y.type !== "sleep" && overlap(x, y)));
    kept.sort((a, c) => a.s - c.s);
    const withDur = kept.filter((x) => len(x) > 0);
    for (let i = 0; i < withDur.length; i++)
      for (let j = i + 1; j < withDur.length; j++) {
        const x = withDur[i];
        const y = withDur[j];
        if (x.type !== "sleep" && y.type !== "sleep" && x.s < y.e && y.s < x.e && x.s <= x.e && y.s <= y.e && questions.length < 3) {
          questions.push(`${x.label ?? x.type} (${clock(x.s)}–${clock(x.e)}) overlaps ${y.label ?? y.type} (${clock(y.s)}–${clock(y.e)}). Check those times.`);
        }
      }
    assumedCount += kept.filter((x) => x.ev.assumed).length;
    timedCount += kept.filter((x) => !x.ev.assumed).length;
    for (const x of kept) {
      const nm = x.label ?? (x.type === "uni" ? "Uni" : cap(x.type));
      if (x.ev.assumed && x.ev.c === "tahajjud") tahajjudAssumed = true;
      else if (x.ev.assumed) assumedNames.add(nm);
      else if (x.ev.inferred) inferredNames.add(nm);
    }
    if (kept.length && !kept.some((x) => x.type === "sleep" && !x.label)) noSleepDays.push(dayLabel(b.days));
    const kinds = kept.filter((x) => x.type !== "sleep" && x.type !== "commute" && !x.label).map((x) => x.type);
    const dom = kinds[0] ?? kept.find((x) => x.type !== "sleep")?.type ?? "sleep";
    const base = NAMES[dom] ?? "My day";
    const isWeekend = dayKey(b.days) === "0,6";
    routines.push({ name: isWeekend ? "Weekend" : base, days: b.days.map((d) => DAY_KEYS[d]), blocks: kept.slice(0, 14).map((x) => ({ type: x.type, label: x.label?.slice(0, 40), start: fmt(x.s), end: fmt(x.e) })) });
  }
  const nonEmpty = routines.filter((r) => r.blocks.length > 0);
  if (nonEmpty.length > 1) {
    for (const r of nonEmpty) if (r.name !== "Weekend") r.name = `${r.name} (${dayLabel(r.days.map((d) => DKEY.indexOf(d)))})`.slice(0, 60);
  }
  // identical names would be confusing in the UI
  const seen = new Map<string, number>();
  for (const r of nonEmpty) {
    const n = seen.get(r.name) ?? 0;
    seen.set(r.name, n + 1);
    if (n) r.name = `${r.name} ${n + 1}`;
  }

  // 5) notes and questions
  const anchorsSeen = [...new Set(E.filter((e) => ANCHOR_CONCEPTS.has(e.c as Concept) && e.c !== "prayer").map((e) => (e.c === "maghrib" || e.c === "iftar" ? "Iftar" : e.c === "sehri" ? "Sehri" : cap(e.c))))];
  const andList = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0]);
  if (anchorsSeen.length) notes.push(`${andList(anchorsSeen)} ${anchorsSeen.length > 1 ? "are" : "is"} added automatically from your city's prayer times, so I did not add ${anchorsSeen.length > 1 ? "them" : "it"} as blocks.`);
  if (ctxGiven) {
    for (const e of E) {
      if (e.userMin === undefined || !(e.c === "fajr" || e.c === "sehri")) continue;
      const real = e.c === "fajr" ? ctx.fajr : ctx.fajr - 40;
      if (Math.abs(real - e.userMin) > 20) notes.push(`You said ${cap(e.c)} is about ${clock(e.userMin)}, but for your city on day 1 it is ${clock(real)}. I use the city's time.`);
    }
  }
  if (inferredNames.size) notes.push(`${[...inferredNames].join(", ")}: no time was given, so I placed ${inferredNames.size > 1 ? "them" : "it"} from what happens just before and after.`);
  if (tahajjudAssumed) notes.push(`Tahajjud has no time, so I put it about 1.5 hours before Fajr (${clock(ctx.fajr - 90)}). Change it if yours differs.`);
  if (assumedNames.size) questions.push(`I guessed the hours for ${[...assumedNames].join(" and ")}. What are your real start and end times?`);
  if (noSleepDays.length) questions.push(`When do you sleep${noSleepDays.length === 1 && nonEmpty.length > 1 ? ` on ${noSleepDays[0]}` : ""}? (e.g. “sleep 11pm to 4am”)`);
  if (E.some((e) => e.days === undefined && !PERSONAL.has(e.c as Concept) && BLOCK_OF[e.c as Concept]) && !E.some((e) => e.days)) questions.push("Which days does this apply to? I assumed Monday to Friday.");
  if (hasTaraweeh) questions.push("Do you pray Taraweeh at the masjid or at home?");
  if (!nonEmpty.length && readingPrefs.length) notes.push("I noted when you like to read the Quran. Add your sleep, work or study times too so I can plan around them.");
  else if (!nonEmpty.length) questions.push("I could not find any times. Try something like “I sleep at 12, wake at 4:30, sehri at 5, uni 9 to 2”.");

  const confidence = nonEmpty.length ? Math.max(0.2, Math.min(0.9, 0.4 + 0.08 * timedCount - 0.12 * assumedCount - 0.05 * questions.length)) : 0.1;
  return {
    routines: nonEmpty,
    preferences: {
      taraweeh: hasTaraweeh || undefined,
      taraweehRakat: rakat && Number(rakat) >= 2 ? Number(rakat) : undefined,
      preferredSlots: preferredSlots.size ? [...preferredSlots] : undefined,
      readingPrefs: readingPrefs.length ? readingPrefs.slice(0, 6) : undefined,
    },
    notes: notes.slice(0, 8),
    confidence,
    questions: questions.slice(0, 5),
  };
}
