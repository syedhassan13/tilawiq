/** Tafsir editions offered in the reader. Slugs verified against spa5k/tafsir_api @ the pinned commit (13 Dec 2026). */
export const TAFSIR_SHA = "311a038bf532fa84566ca1bb2cdbeb210da3d5ed";

export interface TafsirEdition {
  slug: string;
  name: string;
  author: string;
  lang: "en" | "ur";
  level: "concise" | "detailed";
}

export const TAFSIR_EDITIONS: TafsirEdition[] = [
  { slug: "en-tafsir-al-mukhtasar", name: "Al-Mukhtasar", author: "Tafsir Center for Quranic Studies", lang: "en", level: "concise" },
  { slug: "en-al-jalalayn", name: "Tafsir al-Jalalayn", author: "Jalal ad-Din al-Mahalli & as-Suyuti", lang: "en", level: "concise" },
  { slug: "en-tazkirul-quran", name: "Tazkirul Quran", author: "Maulana Wahiduddin Khan", lang: "en", level: "detailed" },
  { slug: "en-tafisr-ibn-kathir", name: "Tafsir Ibn Kathir", author: "Hafiz Ibn Kathir", lang: "en", level: "detailed" },
  { slug: "en-tafsir-maarif-ul-quran", name: "Ma'ariful Quran", author: "Mufti Muhammad Shafi", lang: "en", level: "detailed" },
  { slug: "ur-tafsir-as-saadi-urdu", name: "تفسیر السعدی", author: "Shaykh as-Saadi", lang: "ur", level: "concise" },
  { slug: "ur-tazkirul-quran", name: "تذکیر القرآن", author: "Maulana Wahiduddin Khan", lang: "ur", level: "concise" },
  { slug: "ur-tafsir-bayan-ul-quran", name: "بیان القرآن", author: "Dr. Israr Ahmad", lang: "ur", level: "detailed" },
  { slug: "ur-tafseer-ibn-e-kaseer", name: "تفسیر ابن کثیر", author: "Hafiz Ibn Kathir", lang: "ur", level: "detailed" },
];
export const editionBySlug = (s: string) => TAFSIR_EDITIONS.find((e) => e.slug === s);

export interface TafsirEntry {
  ayah: number;
  text: string;
}

/** Plain text only: strip any markup the upstream editions contain. */
export const cleanTafsir = (t: string) =>
  t
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Exact ayah entry, else the nearest earlier non-empty entry (many editions comment on a group of ayahs). */
export function findTafsir(list: TafsirEntry[], ayah: number): { text: string; from: number } | null {
  const exact = list.find((e) => e.ayah === ayah && e.text.trim());
  if (exact) return { text: exact.text, from: ayah };
  let best: TafsirEntry | null = null;
  for (const e of list) if (e.ayah < ayah && e.text.trim() && (!best || e.ayah > best.ayah)) best = e;
  return best ? { text: best.text, from: best.ayah } : null;
}

const cache = new Map<string, Promise<TafsirEntry[]>>();
export function fetchTafsir(slug: string, surah: number): Promise<TafsirEntry[]> {
  const k = `${slug}/${surah}`;
  if (!cache.has(k)) {
    cache.set(
      k,
      fetch(`/api/tafsir/${slug}/${surah}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((j: { ayahs: TafsirEntry[] }) => j.ayahs)
        .catch((e) => {
          cache.delete(k);
          throw e;
        }),
    );
  }
  return cache.get(k)!;
}
