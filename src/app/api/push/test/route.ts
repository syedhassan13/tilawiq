import { NextResponse } from "next/server";
import { getWebPush, isPushSub, pushConfigured } from "@/lib/push";
import { rateLimit } from "@/lib/ai/ratelimit";

/** Sends one immediate test notification to the subscription in the body. Nothing is stored. */
export async function POST(req: Request) {
  if (!pushConfigured()) return NextResponse.json({ ok: false, error: "Push is not configured on this deployment (missing VAPID keys)." }, { status: 501 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`push:${ip}`, 3, 20).ok) return NextResponse.json({ ok: false, error: "Slow down" }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (!isPushSub(body?.subscription)) return NextResponse.json({ ok: false, error: "Invalid subscription" }, { status: 400 });
  try {
    await getWebPush().sendNotification(body.subscription, JSON.stringify({ title: "Tilawiq", body: "Reminders are on. Your next reading is waiting — bismillah.", url: "/today", tag: "tilawiq-test" }), { TTL: 60 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String((e as Error).message).slice(0, 160) }, { status: 502 });
  }
}
