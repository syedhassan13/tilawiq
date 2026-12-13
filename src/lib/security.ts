import { timingSafeEqual } from "node:crypto";

/**
 * The caller's IP for rate limiting. On Vercel the platform sets these headers itself and overwrites anything the client
 * sends, so they can be trusted there. Elsewhere only the proxy's own header is as safe as the proxy.
 */
export function clientIp(req: Request): string {
  const h = req.headers;
  const ip = h.get("x-vercel-forwarded-for") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").pop() ?? "local";
  return ip.trim().slice(0, 64) || "local";
}

/** Compares two secrets without leaking how many characters matched. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Bearer token from an Authorization header, or null. */
export function bearer(req: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  return m ? m[1] : null;
}

/** Only the app's own paths may be used as a "go here after login" target (never another site). */
export function safeNextPath(next: string | null | undefined, fallback = "/today"): string {
  if (!next || next.length > 200) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}

/**
 * Web Push services a browser can hand out. The server posts to whatever endpoint it is given, so anything else
 * (an internal address, another website) is refused: it would let a caller aim the server at a target of their choice.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[\w-]+\.push\.services\.mozilla\.com$/, /^[\w-]+\.notify\.windows\.com$/, /^web\.push\.apple\.com$/, /^[\w-]+\.push\.apple\.com$/];
export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (endpoint.length > 1000) return false;
  let u: URL;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  return u.protocol === "https:" && !u.port && !u.username && !u.password && PUSH_HOSTS.some((r) => r.test(u.hostname));
}
