"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoredPlan } from "./app-types";
import type { QuranMeta } from "./engine";
import { rangeLabel } from "./describe";

export function urlBase64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export const isIOS = () => typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);
export const isStandalone = () => typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Must be called from a user gesture (iOS requirement). Returns the subscription JSON, or throws with a readable reason. */
export async function subscribePush(): Promise<PushSubscriptionJSON> {
  if (!pushSupported()) throw new Error(isIOS() && !isStandalone() ? "On iPhone, add Tilawiq to your Home Screen first (Share → Add to Home Screen), then enable reminders." : "This browser doesn't support push notifications. Use the calendar export instead.");
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) throw new Error("Push keys are not configured on this deployment. Use the calendar export instead.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications are blocked. Allow them in your browser settings, or use the calendar export.");
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
  return sub.toJSON();
}

export async function showLocalNotification(title: string, body: string, url = "/today") {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) return reg.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url } });
  if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body });
}

/** Upserts the next few days of session reminders for the server-side push scheduler (pg_cron -> /api/push/cron). */
export async function syncServerReminders(sb: SupabaseClient, plan: StoredPlan, meta: QuranMeta, todayNo: number, leadMin: number): Promise<number> {
  const { data } = await sb.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return 0;
  const rows: { user_id: string; client_key: string; fire_at: string; title: string; body: string; kind: string }[] = [];
  for (const d of plan.days) {
    if (d.dayNo < todayNo || d.dayNo > todayNo + 3) continue;
    d.sessions.forEach((s, i) => {
      const [y, m, dd] = d.date.split("-").map(Number);
      const fire = new Date(y, m - 1, dd, Math.floor((s.start - leadMin) / 60), (s.start - leadMin) % 60);
      if (fire.getTime() > Date.now()) rows.push({ user_id: uid, client_key: `d${d.dayNo}-s${i}-v${plan.version}`, fire_at: fire.toISOString(), title: `Tilawiq · Day ${d.dayNo}`, body: `In ${leadMin} min: ${rangeLabel(meta, s.from, s.to)}`, kind: "session" });
    });
  }
  await sb.from("reminders").delete().eq("user_id", uid).is("sent_at", null);
  if (rows.length) await sb.from("reminders").upsert(rows, { onConflict: "user_id,client_key" });
  return rows.length;
}
