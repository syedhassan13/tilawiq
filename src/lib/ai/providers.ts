import { createGroq } from "@ai-sdk/groq";
import type { LanguageModel } from "ai";

export interface Provider {
  name: "premium" | "groq";
  model: LanguageModel;
  label: string;
  /** per-provider call options (for example a lower reasoning effort, which saves tokens) */
  options?: Record<string, Record<string, string>>;
}

/** Keys pasted into dashboards or piped from a shell can carry quotes, spaces or an invisible byte-order mark; HTTP headers reject those. */
export const cleanKey = (k: string | undefined) => (k ?? "").replace(/[^!-~]/g, "").replace(/^["']+|["']+$/g, "");

export const premiumEnabled = () => process.env.PREMIUM_ENABLED === "true" || process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true";

/** Groq models to try, best first. GROQ_MODEL (if set) goes first; the rest are fallbacks if a model is retired or rate-limited. */
export const GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];

/**
 * Provider chain, in order of preference. Groq is used for everyone (free included).
 *   premium (a paid model via the AI Gateway, only when the flag is on and the user is premium)
 *   -> Groq models, best first -> (the caller falls back to the built-in rules)
 * Providers without a key are skipped. Model ids come from env so they can change without a deploy of new code.
 */
export function providerChain(tier: "free" | "premium" = "free"): Provider[] {
  const chain: Provider[] = [];
  if (tier === "premium" && premiumEnabled() && process.env.PREMIUM_AI_MODEL) {
    chain.push({ name: "premium", model: process.env.PREMIUM_AI_MODEL, label: process.env.PREMIUM_AI_MODEL });
  }
  const key = cleanKey(process.env.GROQ_API_KEY);
  if (key) {
    const groq = createGroq({ apiKey: key });
    const ids = [...new Set([process.env.GROQ_MODEL, ...GROQ_MODELS].filter((x): x is string => !!x))];
    for (const id of ids) chain.push({ name: "groq", model: groq(id), label: id, options: id.startsWith("openai/gpt-oss") ? { groq: { reasoningEffort: "low" } } : undefined });
  }
  return chain;
}
