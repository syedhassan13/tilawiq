import { NextResponse } from "next/server";
import { isPushSub } from "@/lib/push";
import { adminClient } from "@/lib/supabase/admin";

/** Stores the push subscription for server-side reminders (needs Supabase). Without Supabase the client still gets in-app reminders + .ics. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!isPushSub(body?.subscription)) return NextResponse.json({ ok: false, error: "Invalid subscription" }, { status: 400 });
  const admin = adminClient();
  if (!admin) return NextResponse.json({ ok: true, stored: false });
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const { data: u } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  if (!u.user) return NextResponse.json({ ok: true, stored: false });
  const s = body.subscription;
  const { error } = await admin.from("push_subscriptions").upsert({ user_id: u.user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, ua: (req.headers.get("user-agent") ?? "").slice(0, 200) }, { onConflict: "endpoint" });
  return NextResponse.json({ ok: !error, stored: !error });
}
