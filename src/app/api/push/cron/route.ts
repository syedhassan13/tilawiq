import { NextResponse } from "next/server";
import { getWebPush, pushConfigured } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";
import { safeEqual } from "@/lib/security";

/**
 * Sends due reminders. Call it every minute from Supabase pg_cron (net.http_get) or any external scheduler with
 * `Authorization: Bearer $CRON_SECRET`. (Vercel Hobby cron is daily only, so it cannot be the main scheduler.)
 */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${process.env.CRON_SECRET}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const admin = adminClient();
  if (!admin || !pushConfigured()) return NextResponse.json({ ok: false, error: "Supabase or VAPID not configured" }, { status: 501 });
  const wp = getWebPush();
  const { data: due, error } = await admin.from("reminders").select("id,user_id,fire_at,title,body").lte("fire_at", new Date().toISOString()).is("sent_at", null).gte("fire_at", new Date(Date.now()-600000).toISOString()).order("fire_at").limit(200);
  if (error) return NextResponse.json({error:"Reminder lookup failed"},{status:503});
  let sent = 0;
  for (const r of due ?? []) {
    const { data: subs } = await admin.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", r.user_id);
    let delivered = false;
    for (const s of subs ?? []) {
      try {
        await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: r.title ?? "Tilawiq", body: r.body ?? "Time for your Quran reading.", url: "/today" }), { TTL: 600 });
        delivered = true;
        sent++;
      } catch (e) {
        if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await admin.from("push_subscriptions").delete().eq("id", s.id);
      }
    }
    if (delivered) await admin.from("reminders").update({ sent_at: new Date().toISOString() }).eq("id", r.id);
  }
  return NextResponse.json({ ok: true, due: due?.length ?? 0, sent });
}
