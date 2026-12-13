import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import type { LanguageModel } from "ai";

export interface Provider {
  name: "premium" | "gemini" | "groq";
  model: LanguageModel;
  label: string;
}

export const premiumEnabled = () => process.env.PREMIUM_ENABLED === "true" || process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true";

/**
 * Provider chain, in order of preference:
 *   premium (paid model via the AI Gateway, only when the flag is on and the user is premium)
 *   -> Gemini Flash-Lite (free tier) -> Groq (free tier, gpt-oss-20b).
 * Providers without a key are skipped. Model ids are env-configurable because free-tier model lists change often.
 */
export function providerChain(tier: "free" | "premium" = "free"): Provider[] {
  const chain: Provider[] = [];
  if (tier === "premium" && premiumEnabled() && process.env.PREMIUM_AI_MODEL) {
    chain.push({ name: "premium", model: process.env.PREMIUM_AI_MODEL, label: process.env.PREMIUM_AI_MODEL });
  }
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    const id = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    chain.push({ name: "gemini", model: google(id), label: id });
  }
  if (process.env.GROQ_API_KEY) {
    const id = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
    chain.push({ name: "groq", model: groq(id), label: id });
  }
  return chain;
}
