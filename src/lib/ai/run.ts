import { generateText } from "ai";
import type { ZodType } from "zod";
import { providerChain, type Provider } from "./providers";
import { heuristicParse, type PrayerCtx } from "./heuristic";
import { checkParse, extractJson } from "./check";
import { ExplainSchema, RoutineParseSchema, SYSTEM_EXPLAIN, SYSTEM_PARSE, type ExplainOut, type RoutineParse } from "./schema";

const TIMEOUT_MS = 14000;

/** Strip contact details before text leaves the server (free-tier providers may log prompts). */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/(\+?\d[\d\s().-]{8,}\d)/g, (m) => (/[:]/.test(m) ? m : "[number]"))
    .slice(0, 1200);
}

/**
 * Ask a model for JSON and validate it ourselves. We do not depend on a provider's "structured output" mode:
 * support for it differs from model to model, while "reply with JSON only" plus our own check works everywhere.
 */
async function askJson<T>(p: Provider, schema: ZodType<T>, system: string, prompt: string): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { text } = await generateText({
        model: p.model,
        system,
        prompt: attempt === 0 ? prompt : `${prompt}\n\nYour previous answer was not valid. Reply with ONLY the JSON object.`,
        temperature: 0,
        providerOptions: p.options,
        maxRetries: 0,
        timeout: TIMEOUT_MS,
        maxOutputTokens: 3000,
      });
      const json = extractJson(text);
      if (json === null) throw new Error("no JSON in reply");
      return schema.parse(json);
    } catch (e) {
      lastErr = e;
      const msg = String((e as Error)?.message ?? e);
      if (/429|quota|rate|RESOURCE_EXHAUSTED|timeout|abort|401|403|API key|decommission|not found|does not exist|model_not_found/i.test(msg)) break; // the same model will not do better: go to the next one
    }
  }
  throw lastErr;
}

export interface ParseOutcome {
  data: RoutineParse;
  provider: string;
  fellBack: boolean;
  errors: string[];
}

const cache = new Map<string, ParseOutcome>();
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const blockCount = (d: RoutineParse) => d.routines.reduce((n, r) => n + r.blocks.length, 0);

export async function parseRoutine(text: string, tier: "free" | "premium" = "free", ctx?: Partial<PrayerCtx>, engine: "ai" | "rules" = "ai"): Promise<ParseOutcome> {
  const clean = scrub(text.trim());
  const key = `${tier}:${ctx?.fajr ?? ""}:${clean.toLowerCase().replace(/\s+/g, " ")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const errors: string[] = [];
  // the rule-based reader always runs: it is the fallback, a hint for the model, and a cross-check on the model's answer
  const draft = heuristicParse(clean, ctx);
  const chain = engine === "rules" ? [] : providerChain(tier);
  if (engine === "ai" && !chain.length) errors.push("AI is not set up on this server");
  if (chain.length) {
    const times = ctx && ctx.fajr !== undefined ? `Prayer times in the person's city on day 1: Fajr ${hhmm(ctx.fajr)}, Sunrise ${hhmm(ctx.sunrise ?? ctx.fajr + 80)}, Dhuhr ${hhmm(ctx.dhuhr ?? 750)}, Asr ${hhmm(ctx.asr ?? 960)}, Maghrib/Iftar ${hhmm(ctx.maghrib ?? 1080)}, Isha ${hhmm(ctx.isha ?? 1170)}. Sehri ends at Fajr.\n` : "";
    const hint = draft.routines.length ? `\nA simple rule-based reader produced this draft. It can be wrong; use it only as a hint and fix its mistakes:\n${JSON.stringify(draft.routines)}\n` : "";
    const prompt = `${times}Text:\n"""\n${clean}\n"""${hint}\nReturn the JSON object.`;
    for (const p of chain) {
      try {
        const raw = await askJson(p, RoutineParseSchema, SYSTEM_PARSE, prompt);
        const { data } = checkParse(raw, clean);
        // the model often skips "I read Quran after fajr"; the rules find it reliably, so keep theirs when the model has none
        if (!data.preferences?.readingPrefs?.length && draft.preferences?.readingPrefs?.length) {
          data.preferences = { ...data.preferences, readingPrefs: draft.preferences.readingPrefs, preferredSlots: data.preferences?.preferredSlots ?? draft.preferences.preferredSlots };
        }
        const gotSomething = blockCount(data) > 0 || !!data.preferences?.readingPrefs?.length || !!data.preferences?.taraweeh;
        if (!gotSomething) {
          errors.push(`${p.name}:${p.label}: nothing usable`);
          continue;
        }
        // a model that skips most of what a plain reader found is probably wrong: keep the rules' answer
        if (blockCount(draft) - blockCount(data) >= 3) {
          errors.push(`${p.name}:${p.label}: missed ${blockCount(draft) - blockCount(data)} blocks the rules found`);
          continue;
        }
        const out: ParseOutcome = { data, provider: `${p.name}:${p.label}`, fellBack: false, errors };
        cache.set(key, out);
        if (cache.size > 200) cache.delete(cache.keys().next().value!);
        return out;
      } catch (e) {
        errors.push(`${p.name}:${p.label}: ${String((e as Error)?.message ?? e).slice(0, 140)}`);
      }
    }
  }
  return { data: draft, provider: "rules", fellBack: true, errors };
}

export interface ExplainFacts {
  lang: "en" | "ur";
  behindPages: number;
  options: { id: string; title: string; summary: string; finishDay: number; maxIncreasePct: number; facts: Record<string, string | number> }[];
}

/** Rewrites the already-computed option summaries in a friendlier voice. Falls back to the template wording. */
export async function explainOptions(facts: ExplainFacts, tier: "free" | "premium" = "free"): Promise<{ out: ExplainOut; provider: string; fellBack: boolean }> {
  const template: ExplainOut = {
    intro: facts.lang === "ur" ? "فکر نہ کریں، آپ اب بھی مکمل کر سکتے ہیں۔" : "No worries — you can still finish. Here are a few gentle ways to catch up.",
    options: facts.options.map((o) => ({ id: o.id, text: o.summary })),
  };
  const prompt = `Language: ${facts.lang}\nApproximately ${Math.round(facts.behindPages)} pages behind.\nOptions (facts are authoritative):\n${JSON.stringify(facts.options)}`;
  for (const p of providerChain(tier)) {
    try {
      const out = await askJson(p, ExplainSchema, SYSTEM_EXPLAIN, prompt);
      const ids = new Set(facts.options.map((o) => o.id));
      const kept = out.options.filter((o) => ids.has(o.id));
      // guard: every option must keep every number from its facts; otherwise use the template text for that option
      const merged = facts.options.map((o) => {
        const t = kept.find((k) => k.id === o.id)?.text;
        if (!t) return { id: o.id, text: o.summary };
        const nums = [...o.summary.matchAll(/\d+/g)].map((m) => m[0]);
        const ok = nums.every((n) => t.includes(n)) || facts.lang === "ur";
        return { id: o.id, text: ok ? t : o.summary };
      });
      return { out: { intro: out.intro, options: merged }, provider: `${p.name}:${p.label}`, fellBack: false };
    } catch {
      /* try next provider */
    }
  }
  return { out: template, provider: "template", fellBack: true };
}
