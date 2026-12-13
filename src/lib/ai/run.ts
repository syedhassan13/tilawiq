import { generateText, Output } from "ai";
import type { ZodType } from "zod";
import { providerChain, type Provider } from "./providers";
import { heuristicParse } from "./heuristic";
import { ExplainSchema, RoutineParseSchema, SYSTEM_EXPLAIN, SYSTEM_PARSE, type ExplainOut, type RoutineParse } from "./schema";

const TIMEOUT_MS = 8000;

/** Strip contact details before text leaves the server (free-tier providers may log prompts). */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/(\+?\d[\d\s().-]{8,}\d)/g, (m) => (/[:]/.test(m) ? m : "[number]"))
    .slice(0, 1200);
}

async function structured<T>(p: Provider, schema: ZodType<T>, system: string, prompt: string): Promise<T> {
  let lastErr: unknown;
  // one retry on invalid output, then the caller falls through to the next provider
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { output } = await generateText({
        model: p.model,
        output: Output.object({ schema }),
        system,
        prompt: attempt === 0 ? prompt : `${prompt}\n\nYour previous answer was invalid. Return ONLY valid JSON for the schema.`,
        temperature: 0,
        maxRetries: 0,
        timeout: TIMEOUT_MS,
      });
      return schema.parse(output);
    } catch (e) {
      lastErr = e;
      const msg = String((e as Error)?.message ?? e);
      if (/429|quota|rate|RESOURCE_EXHAUSTED|timeout|abort|401|403|API key/i.test(msg)) break; // retrying the same provider will not help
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

export async function parseRoutine(text: string, tier: "free" | "premium" = "free"): Promise<ParseOutcome> {
  const clean = scrub(text.trim());
  const key = `${tier}:${clean.toLowerCase().replace(/\s+/g, " ")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const errors: string[] = [];
  for (const p of providerChain(tier)) {
    try {
      const data = await structured(p, RoutineParseSchema, SYSTEM_PARSE, clean);
      const out = { data, provider: `${p.name}:${p.label}`, fellBack: false, errors };
      cache.set(key, out);
      if (cache.size > 200) cache.delete(cache.keys().next().value!);
      return out;
    } catch (e) {
      errors.push(`${p.name}: ${String((e as Error)?.message ?? e).slice(0, 140)}`);
    }
  }
  return { data: heuristicParse(clean), provider: "rules", fellBack: true, errors };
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
      const out = await structured(p, ExplainSchema, SYSTEM_EXPLAIN, prompt);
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
