import * as webpush from "web-push";
import { isAllowedPushEndpoint } from "./security";

let configured = false;
export function pushConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}
export function getWebPush() {
  if (!configured) {
    if (!pushConfigured()) throw new Error("VAPID keys are not configured");
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://tilawiq.vercel.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    configured = true;
  }
  return webpush;
}
export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };
export const isPushSub = (s: unknown): s is PushSub => {
  const x = s as PushSub;
  return !!x && typeof x.endpoint === "string" && isAllowedPushEndpoint(x.endpoint) && typeof x.keys?.p256dh === "string" && typeof x.keys?.auth === "string";
};
