import { NextResponse } from "next/server";
import { TAFSIR_SHA, editionBySlug } from "@/lib/tafsir";

/**
 * Tafsir proxy: pinned-commit jsDelivr first, raw.githubusercontent as fallback (jsDelivr returned a transient 403 during
 * verification). Normalises the two upstream shapes ({ayahs:[...]} and a bare array) to { ayahs: [{ayah,text}] }.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string; surah: string }> }) {
  const { slug, surah } = await ctx.params;
  const n = Number(surah);
  if (!editionBySlug(slug) || !Number.isInteger(n) || n < 1 || n > 114) return NextResponse.json({ error: "unknown edition or surah" }, { status: 404 });
  const urls = [
    `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@${TAFSIR_SHA}/tafsir/${slug}/${n}.json`,
    `https://raw.githubusercontent.com/spa5k/tafsir_api/${TAFSIR_SHA}/tafsir/${slug}/${n}.json`,
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const u of urls) {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
        if (!r.ok) continue;
        const j = await r.json();
        const list = (Array.isArray(j) ? j : j.ayahs) as { ayah: number; text?: string }[];
        const ayahs = list.map((e) => ({ ayah: e.ayah, text: e.text ?? "" }));
        return NextResponse.json({ slug, surah: n, ayahs }, { headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" } });
      } catch {
        /* try next source */
      }
    }
  }
  return NextResponse.json({ error: "tafsir source unavailable" }, { status: 502 });
}
