import { adminClient } from "@/lib/supabase/admin";
import { bearer } from "@/lib/security";

/**
 * Which plan the caller is really on. The browser can say anything it likes, so the plan is never taken from the request body:
 * it comes from the signed-in account (verified token) on the server. No valid token, or any problem, means "free".
 */
export async function serverTier(req: Request): Promise<"free" | "premium"> {
  const token = bearer(req);
  const admin = adminClient();
  if (!token || !admin) return "free";
  try {
    const { data } = await admin.auth.getUser(token);
    if (!data.user) return "free";
    const { data: p } = await admin.from("profiles").select("plan_tier").eq("id", data.user.id).maybeSingle();
    return p?.plan_tier === "premium" ? "premium" : "free";
  } catch {
    return "free";
  }
}
