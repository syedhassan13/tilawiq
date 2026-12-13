import type { RoutineParse } from "./schema";
import { candidates, extractTimes, maskCounts, maskDurations, numWords, prep } from "./timeparse";

/**
 * Checks on whatever an AI model returned, so a wrong or invented answer never reaches the person.
 *  - blocks for prayers / Sehri / Iftar are removed (the planner adds them from real prayer times)
 *  - empty, duplicate and nonsense blocks are removed, blocks are sorted
 *  - a block whose start AND end appear nowhere in the person's text is removed (the model made it up) unless it was marked as a guess
 *  - "(guess)" markers become a question instead of staying in the label
 */
const PRAYER_LABEL = /\b(fajr|fajar|dhuhr|zuhr|zohar|asr|maghrib|isha|taraweeh|tarawih|jum'?ah|jumu'?ah|sehri|suhoor|sahri|iftar|iftaar)\b/i;
const GUESS = /\s*\((?:guess|assumed|approx\.?)\)\s*/i;

const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** Hours (0-23) that the person's text could be talking about, am/pm unknown. */
export function mentionedHours(text: string): Set<number> {
  const { times } = extractTimes(maskCounts(numWords(maskDurations(prep(text)))));
  const out = new Set<number>();
  for (const t of times) for (const c of candidates(t)) out.add(Math.floor(c / 60) % 24);
  // "quarter to five" etc. can land in the hour before; accept neighbours of an exact reading only for minutes < 60 rounding
  return out;
}

export interface CheckResult {
  data: RoutineParse;
  /** blocks removed because they were prayers / invalid / invented */
  removed: string[];
  guessed: string[];
}

export function checkParse(d: RoutineParse, text: string): CheckResult {
  const removed: string[] = [];
  const guessed: string[] = [];
  const hours = mentionedHours(text);
  const hasTimes = hours.size > 0;
  const routines = d.routines
    .map((r) => {
      const seen = new Set<string>();
      const blocks = r.blocks
        .map((b) => ({ ...b }))
        .filter((b) => {
          const name = b.label ?? b.type;
          if (b.type !== "sleep" && b.type !== "work" && b.type !== "uni" && b.label && PRAYER_LABEL.test(b.label)) {
            removed.push(`${name} (prayer times are added automatically)`);
            return false;
          }
          if (b.start === b.end) return false;
          const isGuess = !!b.label && GUESS.test(b.label);
          if (isGuess) {
            b.label = b.label!.replace(GUESS, "").trim() || undefined;
            guessed.push(b.label ?? b.type);
            return true;
          }
          if (hasTimes) {
            const sh = Math.floor(toMin(b.start) / 60);
            const eh = Math.floor(toMin(b.end) / 60);
            // end hour may be rounded up ("4:50" -> 5)
            const near = (h: number) => hours.has(h) || hours.has((h + 23) % 24) || hours.has((h + 1) % 24);
            const supported = hours.has(sh) || hours.has(eh) || (near(sh) && near(eh));
            const inferred = b.type === "custom" && b.label?.toLowerCase() === "tahajjud"; // placed from the story, not stated
            if (!supported && !inferred) {
              removed.push(`${name} ${b.start}–${b.end} (not in what you wrote)`);
              return false;
            }
          }
          const key = `${b.type}|${b.label ?? ""}|${b.start}|${b.end}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .sort((a, b) => toMin(a.start) - toMin(b.start))
        .slice(0, 14);
      return { ...r, name: r.name.slice(0, 60), days: [...new Set(r.days)], blocks };
    })
    .filter((r) => r.blocks.length > 0);
  const notes = [...(d.notes ?? [])];
  if (removed.length) notes.push(`I left out: ${removed.slice(0, 3).join("; ")}.`);
  const questions = [...d.questions];
  if (guessed.length) questions.unshift(`I guessed the hours for ${[...new Set(guessed)].join(" and ")}. What are your real start and end times?`);
  return {
    data: { ...d, routines, notes: notes.slice(0, 8), questions: questions.slice(0, 5).map((q) => q.slice(0, 160)), confidence: Math.max(0, Math.min(1, d.confidence - (guessed.length ? 0.15 : 0) - 0.05 * removed.length)) },
    removed,
    guessed,
  };
}

/** The first JSON object in a model's reply (models sometimes wrap it in text or ``` fences). */
export function extractJson(reply: string): unknown {
  const s = reply.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "");
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch {
    return null;
  }
}
