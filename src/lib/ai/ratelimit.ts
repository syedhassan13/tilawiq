/** Tiny in-memory limiter (per server instance): protects free-tier quotas. Production: move to Supabase `ai_usage`. */
const hits = new Map<string, number[]>();
export function rateLimit(key: string, perMinute = 6, perDay = 30): { ok: boolean; retryAfter?: number } {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < 86_400_000);
  const lastMin = arr.filter((t) => now - t < 60_000).length;
  if (lastMin >= perMinute) return { ok: false, retryAfter: 60 };
  if (arr.length >= perDay) return { ok: false, retryAfter: 3600 };
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.delete(hits.keys().next().value!);
  return { ok: true };
}
