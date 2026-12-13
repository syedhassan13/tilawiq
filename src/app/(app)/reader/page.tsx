"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookMarked, Check, ChevronDown, Languages, Loader2, ScrollText, Type } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Chip, NativeSelect } from "@/components/form";
import { MarkManualDialog } from "@/components/mark-manual-dialog";
import { Pill } from "@/components/ui-kit";
import { useApp } from "@/lib/use-app";
import { useTexts } from "@/lib/quran-client";
import { ayahIndex, locate } from "@/lib/engine/quran";
import { logRange } from "@/lib/actions";
import { rangeLabel } from "@/lib/describe";
import { useStore } from "@/lib/store";
import { TAFSIR_EDITIONS, cleanTafsir, editionBySlug, fetchTafsir, findTafsir, type TafsirEntry } from "@/lib/tafsir";

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const arNum = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d]);
const PAGE = 30;

function ReaderInner() {
  const params = useSearchParams();
  const router = useRouter();
  const app = useApp();
  const set = useStore((s) => s.set);
  const profile = useStore((s) => s.profile);
  const [showEn, setShowEn] = useState(profile.transLang === "en" && profile.showTranslation);
  const [showUr, setShowUr] = useState(profile.transLang === "ur" && profile.showTranslation);
  const [visible, setVisible] = useState(PAGE);
  const [tafsirAyah, setTafsirAyah] = useState<number | null>(null);
  const [manual, setManual] = useState(false);
  const [jump, setJump] = useState(false);
  const started = useRef<number>(0);
  const texts = useTexts(["arabic", "en.sahih", "ur.jalandhry"]);
  const sentinel = useRef<HTMLDivElement>(null);

  const { core, done, today } = app;
  const next = useMemo(() => today?.sessions.find((s) => s.from >= 0 && done?.slice(s.from, s.to + 1).some((x) => !x)), [today, done]);

  const range = useMemo<[number, number] | null>(() => {
    if (!core || !done) return null;
    const f = params.get("from");
    const t = params.get("to");
    if (f != null && t != null && !Number.isNaN(+f) && !Number.isNaN(+t)) return [Math.max(0, +f), Math.min(core.meta.total - 1, +t)];
    if (next) return [next.from, next.to];
    const first = done.indexOf(0);
    const start = first < 0 ? 0 : first;
    return [start, Math.min(core.meta.total - 1, start + 24)];
  }, [core, done, params, next]);

  useEffect(() => {
    started.current = Date.now();
    setVisible(PAGE);
  }, [range?.[0], range?.[1]]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setVisible((v) => v + PAGE), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [range, texts.arabic]);

  const mark = useCallback(
    (upTo: number) => {
      if (!range) return;
      const minutes = (Date.now() - started.current) / 60000;
      const r = logRange(range[0], upTo, "app", minutes);
      started.current = Date.now();
      toast.success(upTo >= range[1] ? "Marked as read — JazakAllah khair!" : "Progress saved up to here");
      r.newBadges.forEach((b) => toast(`🏅 ${b.title}`, { description: b.desc }));
      if (r.caughtUp) toast.success("Comeback! You caught up.");
    },
    [range],
  );

  if (!core || !done || !range) return null;
  const meta = core.meta;
  const [from, to] = range;
  const ar = texts.arabic;
  const count = to - from + 1;
  const shown = Math.min(count, visible);
  const doneInRange = done.slice(from, to + 1).reduce((a, b) => a + b, 0);

  return (
    <div className="rise space-y-3 pb-24">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-cream">Reader</h1>
          <p className="text-sm text-muted-foreground">{rangeLabel(meta, from, to)}</p>
        </div>
        <Pill tone={doneInRange >= count ? "good" : "gold"}>{doneInRange}/{count} read</Pill>
      </header>

      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-border bg-[#052E25]/95 px-4 py-2 backdrop-blur">
        <Chip active={showEn} onClick={() => setShowEn(!showEn)} className="!py-1 text-xs"><Languages className="me-1 inline size-3" />English</Chip>
        <Chip active={showUr} onClick={() => setShowUr(!showUr)} className="!py-1 text-xs"><span className="urdu">اردو</span></Chip>
        <div className="ms-auto flex items-center gap-2" aria-label="Arabic size">
          <Type className="size-4 text-muted-foreground" />
          <Slider className="w-24" value={[profile.arabicSize]} min={22} max={48} step={2} onValueChange={(v) => set({ profile: { ...profile, arabicSize: Array.isArray(v) ? v[0] : v } })} aria-label="Arabic font size" />
        </div>
        <Button size="sm" variant="outline" className="h-8" onClick={() => setJump(true)}><BookMarked className="me-1 size-3.5" /> Go to</Button>
      </div>

      {!ar && (
        <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading the Quran text…</p>
      )}

      {ar && (
        <div className="space-y-3">
          {Array.from({ length: shown }, (_, k) => from + k).map((a) => {
            const loc = locate(meta, a);
            const surah = meta.suras[loc.surah - 1];
            const first = loc.ayah === 1;
            let text = ar[a];
            let bism: string | null = null;
            if (first && loc.surah !== 1 && loc.surah !== 9) {
              const w = text.split(" ");
              bism = w.slice(0, meta.bismillahWords).join(" ");
              text = w.slice(meta.bismillahWords).join(" ");
            }
            const isDone = done[a] === 1;
            return (
              <article key={a} className={`paper rounded-2xl p-4 ${isDone ? "opacity-75" : ""}`} aria-label={`${surah.tname} ${loc.ayah}`}>
                {first && (
                  <div className="mb-3 border-b border-[#D4A24C]/50 pb-3 text-center">
                    <p className="arabic text-2xl text-[#052E25]" lang="ar">سُورَةُ {surah.name}</p>
                    <p className="muted text-xs">{surah.i}. {surah.tname} — {surah.ename} · {surah.type} · {surah.ayas} ayahs</p>
                    {bism && <p className="arabic mt-2 text-center" lang="ar" style={{ fontSize: profile.arabicSize - 2 }}>{bism}</p>}
                  </div>
                )}
                <p className="arabic" lang="ar" style={{ fontSize: profile.arabicSize }}>
                  {text} <span className="text-[#B9852F]">﴿{arNum(loc.ayah)}﴾</span>
                </p>
                {showEn && texts["en.sahih"] && <p className="mt-2 text-[15px] leading-relaxed text-[#1b3a30]">{texts["en.sahih"][a]}</p>}
                {showUr && texts["ur.jalandhry"] && <p className="urdu mt-2 text-lg text-[#1b3a30]" lang="ur">{texts["ur.jalandhry"][a]}</p>}
                <div className="mt-3 flex items-center justify-between border-t border-[#D4A24C]/30 pt-2 text-xs">
                  <span className="muted">{loc.surah}:{loc.ayah}{isDone ? " · read ✓" : ""}</span>
                  <span className="flex gap-1.5">
                    <button type="button" onClick={() => setTafsirAyah(a)} className="inline-flex items-center gap-1 rounded-full border border-[#0B3B2E]/30 px-2.5 py-1 font-medium text-[#0B3B2E] hover:bg-[#0B3B2E]/10">
                      <ScrollText className="size-3.5" /> Tafsir
                    </button>
                    <button type="button" onClick={() => mark(a)} className="inline-flex items-center gap-1 rounded-full bg-[#0B3B2E] px-2.5 py-1 font-medium text-[#F5EBD3]">
                      <Check className="size-3.5" /> Read up to here
                    </button>
                  </span>
                </div>
              </article>
            );
          })}
          {shown < count && <div ref={sentinel} className="flex justify-center py-4 text-muted-foreground"><ChevronDown className="size-5 animate-bounce" /></div>}
          <p className="px-2 pt-2 text-center text-[11px] text-muted-foreground">
            Arabic: Tanzil Project (verbatim, unaltered) · English: Saheeh International · Urdu: Fateh Muhammad Jalandhry. Translations are by their translators; tafsir is shown as published and never written by AI.
          </p>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[3.9rem] z-30 border-t border-border bg-[#052E25]/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl gap-2">
          <Button className="h-11 flex-1 font-semibold" onClick={() => mark(to)}><Check className="me-1 size-4" /> Done — mark {count} ayahs read</Button>
          <Button variant="outline" className="h-11" onClick={() => setManual(true)}>Mushaf</Button>
        </div>
      </div>

      <TafsirSheet ayah={tafsirAyah} onClose={() => setTafsirAyah(null)} defaultLang={profile.transLang} />
      <MarkManualDialog open={manual} onOpenChange={setManual} defaultFrom={from} defaultTo={to} />
      <Sheet open={jump} onOpenChange={setJump}>
        <SheetContent side="bottom" className="rounded-t-3xl border-gold/30 bg-[#0B3B2E] px-4 pb-8 pt-5">
          <SheetHeader className="p-0 text-start"><SheetTitle className="font-display text-2xl text-cream">Go to…</SheetTitle><SheetDescription>Open any part of the Quran to read.</SheetDescription></SheetHeader>
          <JumpTo onGo={(a, b) => { setJump(false); router.push(`/reader?from=${a}&to=${b}`); }} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function JumpTo({ onGo }: { onGo: (a: number, b: number) => void }) {
  const { core } = useApp();
  const [surah, setSurah] = useState("1");
  if (!core) return null;
  const s = core.meta.suras[Number(surah) - 1];
  return (
    <div className="mt-3 space-y-3">
      <NativeSelect value={surah} onChange={setSurah} options={core.meta.suras.map((x) => ({ value: String(x.i), label: `${x.i}. ${x.tname} — ${x.ename}` }))} ariaLabel="Surah" />
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => onGo(ayahIndex(core.meta, s.i, 1), Math.min(s.start + s.ayas - 1, ayahIndex(core.meta, s.i, 1) + 39))}>Start of surah</Button>
        <Button variant="outline" onClick={() => { const f = core.meta.juzStart[Math.max(0, core.meta.juzStart.findLastIndex((x) => x <= s.start))]; onGo(f, Math.min(f + 39, core.meta.total - 1)); }}>Start of its para</Button>
      </div>
    </div>
  );
}

function TafsirSheet({ ayah, onClose, defaultLang }: { ayah: number | null; onClose: () => void; defaultLang: "en" | "ur" }) {
  const { core } = useApp();
  const tafsirId = useStore((s) => s.profile.tafsirId);
  const profile = useStore((s) => s.profile);
  const set = useStore((s) => s.set);
  const [data, setData] = useState<TafsirEntry[] | null>(null);
  const [err, setErr] = useState(false);
  const [loading, setLoading] = useState(false);
  const loc = core && ayah != null ? locate(core.meta, ayah) : null;
  const ed = editionBySlug(tafsirId) ?? TAFSIR_EDITIONS[0];

  useEffect(() => {
    if (!loc) return;
    let live = true;
    setLoading(true);
    setErr(false);
    setData(null);
    fetchTafsir(ed.slug, loc.surah)
      .then((d) => live && setData(d))
      .catch(() => live && setErr(true))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [ed.slug, loc?.surah]); // eslint-disable-line react-hooks/exhaustive-deps

  const found = data && loc ? findTafsir(data, loc.ayah) : null;
  return (
    <Sheet open={ayah != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl border-gold/30 bg-[#F5EBD3] px-4 pb-8 pt-5 text-[#0b2a21]">
        <SheetHeader className="p-0 text-start">
          <SheetTitle className="font-display text-2xl text-[#052E25]">Tafsir {loc ? `· ${loc.surah}:${loc.ayah}` : ""}</SheetTitle>
          <SheetDescription className="text-[#4a5b52]">{ed.name} — {ed.author}. Shown exactly as published; Tilawiq&apos;s AI never writes tafsir.</SheetDescription>
        </SheetHeader>
        <div className="mt-3">
          <NativeSelect ariaLabel="Tafsir edition" value={ed.slug} onChange={(v) => set({ profile: { ...profile, tafsirId: v } })} options={TAFSIR_EDITIONS.map((e) => ({ value: e.slug, label: `${e.lang === "ur" ? "اردو" : "EN"} · ${e.name} (${e.level})` }))} className="border-[#0B3B2E]/30 bg-white/60 !text-[#052E25]" />
        </div>
        <div className="mt-4">
          {loading && <p className="flex items-center gap-2 text-sm text-[#4a5b52]"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
          {err && <p className="text-sm text-red-800">Couldn&apos;t reach the tafsir source (you may be offline). Try again, or pick another edition.</p>}
          {found && (
            <>
              {found.from !== loc?.ayah && <p className="mb-2 text-xs text-[#4a5b52]">This commentary covers a group of ayahs beginning at {loc?.surah}:{found.from}.</p>}
              <div className={`whitespace-pre-line leading-relaxed ${ed.lang === "ur" ? "urdu text-lg" : "text-[15px]"}`} dir={ed.lang === "ur" ? "rtl" : "ltr"}>
                {cleanTafsir(found.text)}
              </div>
            </>
          )}
          {data && !found && <p className="text-sm text-[#4a5b52]">No commentary for this ayah in {ed.name}.</p>}
        </div>
        <p className="mt-4 text-[10px] text-[#4a5b52]">Source: spa5k/tafsir_api ({defaultLang === "ur" ? "اردو" : "English"} edition list). Each edition keeps its publisher&apos;s licence — see Credits.</p>
      </SheetContent>
    </Sheet>
  );
}

export default function ReaderPage() {
  return (
    <Suspense fallback={null}>
      <ReaderInner />
    </Suspense>
  );
}
