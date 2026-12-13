import { NextResponse } from "next/server";
import { getWebPush, isPushSub, pushConfigured } from "@/lib/push";
import { rateLimit } from "@/lib/ai/ratelimit";
import { clientIp } from "@/lib/security";

/** Sends one immediate test notification to the subscription in the body. Nothing is stored. */
export async function POST(req: Request) {
  if (!pushConfigured()) return NextResponse.json({ ok: false, error: "Push is not configured on this deployment (missing VAPID keys)." }, { status: 501 });
  if (!rateLimit(`push:${clientIp(req)}`, 3, 20).ok) return NextResponse.json({ ok: false, error: "Slow down" }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (!isPushSub(body?.subscription)) return NextResponse.json({ ok: false, error: "Invalid subscription" }, { status: 400 });
  try {
    await getWebPush().sendNotification(body.subscription, JSON.stringify({ title: "Tilawiq", body: "Reminders are on. Your next reading is waiting — bismillah.", url: "/today", tag: "tilawiq-test" }), { TTL: 60 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: "The notification service did not accept that. Turn reminders off and on again." }, { status: ((e as { statusCode?: number }).statusCode ?? 0) === 410 ? 410 : 502 });
  }
}
