import { NextResponse } from "next/server";
import { z } from "zod";
import { explainOptions } from "@/lib/ai/run";
import { rateLimit } from "@/lib/ai/ratelimit";
import { serverTier } from "@/lib/ai/tier";
import { clientIp } from "@/lib/security";

export const maxDuration = 30;
const Body = z.object({
  lang: z.enum(["en", "ur"]).default("en"),
  behindPages: z.number().min(0).max(700),
  options: z
    .array(z.object({ id: z.string().max(30), title: z.string().max(80), summary: z.string().max(400), finishDay: z.number(), maxIncreasePct: z.number(), facts: z.record(z.string(), z.union([z.string(), z.number()])) }))
    .min(1)
    .max(6),
});

export async function POST(req: Request) {
  const rl = rateLimit(`explain:${clientIp(req)}`);
  if (!rl.ok || !rateLimit("explain:all", 120, 4000).ok) return NextResponse.json({ ok: false }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "bad request" }, { status: 400 });
  const r = await explainOptions(parsed.data, await serverTier(req));
  return NextResponse.json({ ok: true, ...r.out, provider: r.provider, fellBack: r.fellBack });
}
