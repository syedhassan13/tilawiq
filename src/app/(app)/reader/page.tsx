"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { NativeSelect } from "@/components/form";
import { MarkManualDialog } from "@/components/mark-manual-dialog";
import { AyahMarker, Cartouche, DiamondRule } from "@/components/ornaments";
import { useMotion } from "@/components/motion";
import { useApp } from "@/lib/use-app";
import { useT } from "@/lib/i18n";
import { useTexts } from "@/lib/quran-client";
import { ayahIndex, juzOf, locate } from "@/lib/engine/quran";
import { confirmPlanCredit, logRange } from "@/lib/actions";
import { fmtDur, paraRuku, rangeLabel } from "@/lib/describe";
import { useStore } from "@/lib/store";
import { TAFSIR_EDITIONS, cleanTafsir, editionBySlug, fetchTafsir, findTafsir, type TafsirEntry } from "@/lib/tafsir";

const PAGE = 30;

function ReaderInner() {
  const params = useSearchParams();
  const router = useRouter();
  const app = useApp();
  const t = useT();
  const set = useStore((s) => s.set);
  const profile = useStore((s) => s.profile);
  const mo = useMotion();
  const [showEn, setShowEn] = useState(profile.transLang === "en" && profile.showTranslation);
  const [showUr, setShowUr] = useState(profile.transLang === "ur" && profile.showTranslation);
  const [visible, setVisible] = useState(PAGE);
  const [tafsirAyah, setTafsirAyah] = useState<number | null>(null);
  const [manual, setManual] = useState(false);
  const [jump, setJump] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const started = useRef<number>(0);
  const texts = useTexts(["arabic", "en.sahih", "ur.jalandhry"]);
  const sentinel = useRef<HTMLDivElement>(null);

  const { core, done, today, plan } = app;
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
      if (!confirmPlanCredit()) return;
      const r = logRange(range[0], upTo, "app", minutes);
      started.current = Date.now();
      toast.success(upTo >= range[1] ? "Marked as read — JazakAllah khair!" : "Progress saved up to here");
      r.newBadges.forEach((b) => toast(`${b.title}`, { description: b.desc }));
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

  let currentAyah = -1;
  for (let a = from; a <= to; a++) if (done[a] !== 1) { currentAyah = a; break; }

  const sittingIdx = today ? today.sessions.findIndex((s) => s.from === from && s.to === to) : -1;
  const sitting = sittingIdx >= 0 ? today!.sessions[sittingIdx] : null;
  const title = sitting ? `Sitting ${sittingIdx + 1} · ${rangeLabel(meta, from, to)}` : rangeLabel(meta, from, to);
  const minutes = sitting ? Math.round(sitting.readingMin) : null;
  const nextUp = plan?.days
    .filter((d) => d.dayNo >= app.dayIdx)
    .flatMap((d) => d.sessions)
    .find((s) => s.from > to && done.slice(s.from, s.to + 1).some((x) => !x));

  return (
    <div className="-mx-4 -mt-[22px] flex flex-col">
      <header className="sticky top-0 z-20 flex flex-col gap-3 bg-parchment px-4 pb-3 pt-[18px]">
        <div className="flex items-center gap-2">
          <Link href="/today" aria-label="Back to Today" className="-ms-2.5 flex size-11 items-center justify-center !text-ink">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="rtl:rotate-180"><path d="M15 5l-7 7 7 7" /></svg>
          </Link>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="line-clamp-2 font-display text-[19px] leading-tight text-ink">{title}</h1>
            <p className="text-xs text-ink-muted">{doneInRange} of {count} ayahs{minutes ? ` · about ${fmtDur(minutes)}` : ""}</p>
          </div>
          <button type="button" aria-label="I read in my Mushaf" onClick={() => setManual(true)} className="flex size-11 items-center justify-center text-ink">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5z" /><path d="M8 12l2 2 3.5-4" /></svg>
          </button>
          <button type="button" aria-label="Go to ayah" onClick={() => setJump(true)} className="-me-2.5 flex size-11 items-center justify-center text-ink">
            <Search className="size-5" />
          </button>
        </div>
        <div className="flex items-center gap-2.5">
          <div role="group" aria-label="Translation language" className="flex overflow-hidden rounded-md border border-ink">
            <button type="button" aria-pressed={showEn} onClick={() => setShowEn(!showEn)} className={`h-9 px-3.5 text-[13px] font-medium ${showEn ? "bg-ink text-on-lapis" : "text-ink"}`}>English</button>
            <button type="button" aria-pressed={showUr} onClick={() => setShowUr(!showUr)} className={`amiri h-9 px-3.5 text-[15px] ${showUr ? "bg-ink text-on-lapis" : "text-ink"}`}>اردو</button>
          </div>
          <button type="button" aria-expanded={sizeOpen} onClick={() => setSizeOpen(!sizeOpen)} className="h-9 rounded-md border border-rule px-3 text-[13px] text-ink">Aa&nbsp; Size</button>
          <div className="ms-auto text-xs font-semibold text-gold-text">Para {juzOf(meta, from)} · Ruku {paraRuku(meta, from)}</div>
        </div>
        {sizeOpen && (
          <div className="flex items-center gap-3 rounded-md border border-rule bg-vellum px-3 py-2">
            <span className="amiri text-sm text-ink-muted" aria-hidden="true">ع</span>
            <Slider className="flex-1" value={[profile.arabicSize]} min={22} max={48} step={2} onValueChange={(v) => set({ profile: { ...profile, arabicSize: Array.isArray(v) ? v[0] : v } })} aria-label="Arabic font size" />
            <span className="amiri text-2xl text-ink" aria-hidden="true">ع</span>
          </div>
        )}
        <div aria-hidden="true" className="h-[3px] overflow-hidden rounded-sm bg-track"><div {...mo("grow", 0.6, "w-full", { animationDuration: "1.2s" })}><div className="h-[3px] rounded-sm bg-gold" style={{ width: `${Math.max(2, (doneInRange / count) * 100)}%` }} /></div></div>
      </header>

      {!ar && <p className="flex items-center gap-2 px-4 py-8 text-sm text-ink-muted"><Loader2 className="size-4 animate-spin" /> Loading the Quran text…</p>}

      {ar && (
        <div className="px-3">
          <div {...mo("rise", 0.1, "border border-gold bg-vellum p-[7px]", { animationDuration: ".9s" })}>
            <div className="flex flex-col gap-3.5 border-2 border-lapis p-[18px] outline outline-1 -outline-offset-[6px] outline-gold">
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
                const idx = a - from;
                const lead = mo.entering && idx === 0; // only the first two ayahs animate on load
                const markAnim = [lead && "tq-pop .8s var(--ease-out-soft) 1.6s both", a === currentAyah && `tq-breathe 3.5s ease-in-out ${lead ? "2.6s" : "0s"} infinite`].filter(Boolean).join(", ");
                return (
                  <article key={a} {...(idx === 1 ? mo("rise", 2.1, "flex flex-col gap-3.5", { animationDuration: "1s" }) : { className: "flex flex-col gap-3.5" })} aria-label={`${surah.tname} ${loc.ayah}`}>
                    {a > from && !first && <DiamondRule animate={idx === 1} />}
                    {first && (
                      <div className="flex flex-col items-center gap-2 text-center">
                        <Cartouche animate={mo.entering && idx === 0}>سُورَةُ {surah.name}</Cartouche>
                        <p className="text-xs text-ink-muted">{surah.i}. {surah.tname} — {surah.ename} · {surah.type} · {surah.ayas} ayahs</p>
                        {bism && <p className="arabic text-center text-ink" lang="ar" style={{ fontSize: profile.arabicSize - 2 }}>{bism}</p>}
                      </div>
                    )}
                    <p {...(idx === 0 ? mo("fade", 1, "arabic text-justify text-ink", { fontSize: profile.arabicSize, animationDuration: "1.4s" }) : { className: "arabic text-justify text-ink", style: { fontSize: profile.arabicSize } })} lang="ar" dir="rtl">
                      {text} <AyahMarker n={loc.ayah} className={a === currentAyah ? "tq-loop" : undefined} style={markAnim ? { animation: markAnim } : undefined} />
                    </p>
                    {showEn && texts["en.sahih"] && <p {...(idx === 0 ? mo("fade", 1.5, "text-[15px] leading-relaxed text-ink-soft", { animationDuration: "1.2s" }) : { className: "text-[15px] leading-relaxed text-ink-soft" })}>{texts["en.sahih"][a]}</p>}
                    {showUr && texts["ur.jalandhry"] && <p {...(idx === 0 ? mo("fade", 1.5, "urdu text-[15px] leading-[2.3] text-ink-soft", { animationDuration: "1.2s" }) : { className: "urdu text-[15px] leading-[2.3] text-ink-soft" })} lang="ur">{texts["ur.jalandhry"][a]}</p>}
                    <div {...(idx === 0 ? mo("fade", 1.8, "flex items-center gap-1.5", { animationDuration: "1s" }) : { className: "flex items-center gap-1.5" })}>
                      <div className="me-auto text-xs font-semibold text-gold-text">{loc.surah} : {loc.ayah}{isDone ? " · read ✓" : ""}</div>
                      <button type="button" onClick={() => setTafsirAyah(a)} className="h-9 px-2.5 text-[13px] font-medium text-ink">Tafsir</button>
                      <button type="button" onClick={() => mark(a)} className="flex h-9 items-center gap-1.5 rounded-md border border-lapis px-3 text-[13px] font-semibold text-lapis">
                        <Check className="size-3.5" strokeWidth={2.4} /> Read up to here
                      </button>
                    </div>
                  </article>
                );
              })}
              {shown < count && <div ref={sentinel} className="flex justify-center py-2 text-ink-muted"><ChevronDown className="size-5" /></div>}
            </div>
          </div>
          <p className="px-2 pb-4 pt-3 text-center text-[11px] leading-relaxed text-ink-muted">
            Arabic: Tanzil Project (verbatim, unaltered) · English: Saheeh International · Urdu: Fateh Muhammad Jalandhry. Translations are by their translators; tafsir is shown as published and never written by AI.
          </p>
        </div>
      )}

      {/* "Finish sitting" dock replaces the tab bar on this screen */}
      <div {...mo("dock", 0.4, "mb-safe fixed bottom-0 left-1/2 z-40 flex w-full max-w-[480px] -translate-x-1/2 items-center gap-3 bg-lapis px-4 pb-5 pt-3")}>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {nextUp ? (
            <>
              <div className="text-xs text-on-lapis-muted">Next up after this sitting</div>
              <div className="truncate text-sm font-semibold text-on-lapis">{rangeLabel(meta, nextUp.from, nextUp.to)}</div>
            </>
          ) : (
            <div className="text-xs text-on-lapis-muted">{t("reader")} · {count} ayahs</div>
          )}
        </div>
        <Button variant="gold" className="h-12 px-4 text-sm" onClick={() => mark(to)} aria-label={`Finish sitting — mark ${count} ayahs read`}>
          Finish sitting
        </Button>
      </div>

      <TafsirSheet ayah={tafsirAyah} onClose={() => setTafsirAyah(null)} defaultLang={profile.transLang} />
      <MarkManualDialog open={manual} onOpenChange={setManual} defaultFrom={from} defaultTo={to} />
      <Sheet open={jump} onOpenChange={setJump}>
        <SheetContent side="bottom" className="mx-auto max-w-[480px] border-t border-gold bg-vellum px-4 pb-8 pt-5">
          <SheetHeader className="p-0 text-start"><SheetTitle className="font-display text-2xl text-ink">Go to…</SheetTitle><SheetDescription className="text-ink-muted">Open any part of the Quran to read.</SheetDescription></SheetHeader>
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
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto mx-auto max-w-[480px] border-t border-gold bg-vellum px-4 pb-8 pt-5 text-ink">
        <SheetHeader className="p-0 text-start">
          <SheetTitle className="font-display text-2xl text-ink">Tafsir {loc ? `· ${loc.surah}:${loc.ayah}` : ""}</SheetTitle>
          <SheetDescription className="text-ink-muted">{ed.name} — {ed.author}. Shown exactly as published; Tilawiq&apos;s AI never writes tafsir.</SheetDescription>
        </SheetHeader>
        <div className="mt-3">
          <NativeSelect ariaLabel="Tafsir edition" value={ed.slug} onChange={(v) => set({ profile: { ...profile, tafsirId: v } })} options={TAFSIR_EDITIONS.map((e) => ({ value: e.slug, label: `${e.lang === "ur" ? "اردو" : "EN"} · ${e.name} (${e.level})` }))} />
        </div>
        <div className="mt-4">
          {loading && <p className="flex items-center gap-2 text-sm text-ink-muted"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
          {err && <p className="text-sm text-vermillion">Couldn&apos;t reach the tafsir source (you may be offline). Try again, or pick another edition.</p>}
          {found && (
            <>
              {found.from !== loc?.ayah && <p className="mb-2 text-xs text-ink-muted">This commentary covers a group of ayahs beginning at {loc?.surah}:{found.from}.</p>}
              <div className={`whitespace-pre-line leading-relaxed ${ed.lang === "ur" ? "urdu text-lg" : "text-[15px]"}`} dir={ed.lang === "ur" ? "rtl" : "ltr"}>
                {cleanTafsir(found.text)}
              </div>
            </>
          )}
          {data && !found && <p className="text-sm text-ink-muted">No commentary for this ayah in {ed.name}.</p>}
        </div>
        <p className="mt-4 text-[10px] text-ink-muted">Source: spa5k/tafsir_api ({defaultLang === "ur" ? "اردو" : "English"} edition list). Each edition keeps its publisher&apos;s licence — see Credits.</p>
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
