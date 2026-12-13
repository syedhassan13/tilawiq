import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/ai/ratelimit";
import { bearer, clientIp } from "@/lib/security";

/**
 * Deletes the signed-in person's account. Every table that holds their data points at the auth user with
 * "on delete cascade", so removing the user removes their plans, routines, logs, reminders and push subscriptions with it.
 * The caller proves who they are with their own session token; nobody can delete someone else's account.
 */
export async function POST(req: Request) {
  if (!rateLimit(`del:${clientIp(req)}`, 3, 10).ok) return NextResponse.json({ ok: false, error: "Slow down and try again in a minute." }, { status: 429 });
  const token = bearer(req);
  const admin = adminClient();
  if (!admin) return NextResponse.json({ ok: false, error: "Accounts are not enabled on this site." }, { status: 501 });
  if (!token) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ ok: false, error: "Your session has expired. Sign in again, then retry." }, { status: 401 });
  const { error: delErr } = await admin.auth.admin.deleteUser(data.user.id);
  if (delErr) return NextResponse.json({ ok: false, error: "Could not delete the account. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
