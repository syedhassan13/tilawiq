import { NextResponse } from "next/server";
import { z } from "zod";
import { parseRoutine } from "@/lib/ai/run";
import { providerChain } from "@/lib/ai/providers";
import { rateLimit } from "@/lib/ai/ratelimit";
import { serverTier } from "@/lib/ai/tier";
import { clientIp } from "@/lib/security";

export const maxDuration = 45;
export const dynamic = "force-dynamic";
const minute = z.number().int().min(0).max(1439);
const Body = z.object({
  text: z.string().min(3).max(1500),
  /** "ai" = ask Groq (rules are the fallback); "rules" = built-in reader only */
  engine: z.enum(["ai", "rules"]).optional(),
  /** the person's prayer times on Day 1 (minutes after midnight): lets "after fajr" and "sehri" be placed on their real clock */
  ctx: z.object({ fajr: minute, sunrise: minute, dhuhr: minute, asr: minute, maghrib: minute, isha: minute }).partial().optional(),
});

/** Tells the screen whether the AI option can be used (a Groq key is set). Never reveals the key. */
export async function GET() {
  return NextResponse.json({ ai: providerChain("free").length > 0, model: providerChain("free")[0]?.label ?? null });
}

export async function POST(req: Request) {
  const rl = rateLimit(`parse:${clientIp(req)}`);
  // one shared ceiling for the whole site, so a flood from many addresses cannot use up the AI allowance
  if (rl.ok && !rateLimit("parse:all", 120, 4000).ok) return NextResponse.json({ ok: false, error: "Busy right now. Please try again in a minute." }, { status: 429, headers: { "Retry-After": "60" } });
  if (!rl.ok) return NextResponse.json({ ok: false, error: "Too many requests. Please try again shortly." }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Describe your day in a sentence or two." }, { status: 400 });
  const r = await parseRoutine(parsed.data.text, await serverTier(req), parsed.data.ctx, parsed.data.engine ?? "ai");
  return NextResponse.json({ ok: true, data: r.data, provider: r.provider, fellBack: r.fellBack, reasons: r.errors.slice(0, 3) });
}
