import { NextResponse } from "next/server";
import { z } from "zod";
import { explainOptions } from "@/lib/ai/run";
import { rateLimit } from "@/lib/ai/ratelimit";

export const maxDuration = 30;
const Body = z.object({
  lang: z.enum(["en", "ur"]).default("en"),
  tier: z.enum(["free", "premium"]).optional(),
  behindPages: z.number().min(0).max(700),
  options: z
    .array(z.object({ id: z.string().max(30), title: z.string().max(80), summary: z.string().max(400), finishDay: z.number(), maxIncreasePct: z.number(), facts: z.record(z.string(), z.union([z.string(), z.number()])) }))
    .min(1)
    .max(6),
});

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rl = rateLimit(`explain:${ip}`);
  if (!rl.ok) return NextResponse.json({ ok: false }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "bad request" }, { status: 400 });
  const { tier, ...facts } = parsed.data;
  const r = await explainOptions(facts, tier ?? "free");
  return NextResponse.json({ ok: true, ...r.out, provider: r.provider, fellBack: r.fellBack });
}
