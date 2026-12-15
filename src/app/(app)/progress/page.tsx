"use client";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eyebrow } from "@/components/ui-kit";
import { Star } from "@/components/ornaments";
import { useCountUp, useMotion } from "@/components/motion";
import { getAchievements, undoLog } from "@/lib/actions";
import { useApp } from "@/lib/use-app";
import { useT } from "@/lib/i18n";
import { juzCompletion, longestStreak } from "@/lib/streak";
import { pagesDone, pagesIn } from "@/lib/engine/quran";
import { rangeLabel } from "@/lib/describe";
import { juzRange } from "@/lib/engine";
import { useStore } from "@/lib/store";

/** Arabic mark printed in each medallion. */
const MARK: Record<string, string> = { first_juz: "١", streak_3: "٣", streak_7: "٧", streak_15: "١٥", juz_10: "١٠", juz_20: "٢٠", fajr_reader: "ف", comeback: "ع", last10: "ق", khatm: "خ" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (iso: string) => `${iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`;
const SEGMENT = "M-7.87,-85.64 A86 86 0 0 1 7.87,-85.64 L5.31,-57.76 A58 58 0 0 0 -5.31,-57.76 Z";

export default function ProgressPage() {
  const app = useApp();
  const t = useT();
  const router = useRouter();
  const earned = useStore((s) => s.earned);
  const { core, plan, done, today } = app;
  const juz = useMemo(() => (core && done ? juzCompletion(core.meta, done) : []), [core, done]);
  const badges = useMemo(() => (core && done ? getAchievements() : []), [core, done, app.logs, app.todayISO]); // eslint-disable-line react-hooks/exhaustive-deps
  const mo = useMotion();
  const pctTarget = core && done ? Math.round((app.doneCount / core.meta.total) * 100) : 0;
  const pctShown = useCountUp(pctTarget);
  if (!core || !done || !plan) return null;

  const meta = core.meta;
  const juzDone = juz.filter((x) => x >= 0.999).length;
  const best = longestStreak(new Set(app.logs.map((l) => l.date)), app.settings.startDate, app.todayISO);
  const donePages = pagesDone(meta, done);
  const plannedPages = plan.days.filter((d) => d.dayNo < app.dayIdx && d.ayahCount > 0).reduce((s, d) => s + pagesIn(meta, d.from, d.to), 0);
  const aheadPages = donePages - plannedPages;
  const khatm = juzDone === 30;
  const earnedCount = badges.filter((b) => b.earned).length;
  const openPara = (i: number) => {
    const [a, b] = juzRange(meta, i + 1);
    router.push(`/reader?from=${a}&to=${Math.min(b, a + 39)}`);
  };

  return (
    <div className="flex flex-col gap-[18px] pb-4">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-[27px] leading-[1.1] text-ink">{t("progress")}</h1>
        <p className="text-[13px] leading-snug text-ink-muted">Gentle, private, and just between you and Allah — no leaderboards.</p>
      </header>

      {khatm && (
        <div className="rounded-lg bg-lapis p-4 text-center text-on-lapis">
          <p className="font-display text-3xl text-gold-bright">Khatm ✦</p>
          <p className="text-sm">You completed the Quran. May Allah accept it from you.</p>
        </div>
      )}

      <div className="flex flex-col items-center gap-3.5">
        <div {...mo("rise", 0, "relative size-[200px]", { animationDuration: ".9s" })} role="group" aria-label={`Khatm map: ${juzDone} of 30 paras complete, ${pctTarget}% of the Quran`}>
          <svg viewBox="-100 -100 200 200" className="absolute inset-0 size-full">
            {juz.map((f, i) => {
              const full = f >= 0.999;
              return (
                <g
                  key={i}
                  transform={`rotate(${i * 12})`}
                  role="link"
                  tabIndex={0}
                  aria-label={`Para ${i + 1}: ${Math.round(f * 100)}% — open in the reader`}
                  className="cursor-pointer outline-none focus-visible:[&>path]:stroke-lapis"
                  onClick={() => openPara(i)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), openPara(i))}
                >
                  <path d={SEGMENT} strokeWidth="1" {...mo("fade", 0.3 + i * 0.05, undefined, { animationDuration: ".5s" })} style={{ ...mo("fade", 0.3 + i * 0.05, undefined, { animationDuration: ".5s" }).style, fill: full ? "var(--gold)" : f > 0 ? "var(--gold-wash)" : "none", stroke: full || f > 0 ? "var(--gold)" : "var(--ring-empty)" }} />
                </g>
              );
            })}
            <circle r="94" fill="none" strokeWidth="0.8" strokeDasharray="1.5 3" className="tq-svg tq-loop" style={{ stroke: "var(--gold)", animation: "tq-spin 80s linear infinite" }} pointerEvents="none" />
            <circle r="52" style={{ fill: "var(--lapis)" }} pointerEvents="none" />
            <circle r="47" fill="none" strokeWidth="0.8" style={{ stroke: "var(--gold-line)" }} pointerEvents="none" />
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-on-lapis">
            <div className="font-display text-[28px] font-semibold leading-none tabular-nums">{app.doneCount > 0 && pctTarget === 0 ? "<1" : pctShown}%</div>
            <div className="mt-1 text-[10px] uppercase tracking-wider text-on-lapis-muted">of the Quran</div>
          </div>
        </div>

        <div {...mo("rise", 1.4, "ruled-solid grid w-full grid-cols-3")}>
          <div className="flex flex-col gap-0.5 px-1 py-2.5 text-center">
            <div dir="ltr" className="font-display text-xl font-semibold">{juzDone}<span className="text-[13px] text-ink-muted"> / 30</span></div>
            <div className="bidi text-[11px] text-ink-muted">paras complete</div>
          </div>
          <div className="flex flex-col gap-0.5 border-x border-dotted border-gold px-1 py-2.5 text-center">
            <div dir="ltr" className="font-display text-xl font-semibold">{donePages.toFixed(0)}<span className="text-[13px] text-ink-muted"> / 604</span></div>
            <div className="bidi text-[11px] text-ink-muted">pages · {app.doneCount.toLocaleString()} ayahs</div>
          </div>
          <div className="flex flex-col gap-0.5 px-1 py-2.5 text-center">
            {aheadPages >= 0 ? (
              <>
                <div className="font-display text-xl font-semibold text-lapis">{aheadPages > 1 ? aheadPages.toFixed(1) : "✓"}</div>
                <div className="bidi text-[11px] text-ink-muted">{aheadPages > 1 ? "pages ahead" : t("on_track")}</div>
              </>
            ) : (
              <>
                <div className="font-display text-xl font-semibold text-vermillion">{(-aheadPages).toFixed(1)}</div>
                <div className="bidi text-[11px] text-ink-muted">pages to catch up</div>
              </>
            )}
          </div>
        </div>
      </div>

      <div {...mo("rise", 1.6, "grid grid-cols-3 gap-2")}>
        {[
          { k: "Daily goal", v: today && today.ayahCount ? `${pagesIn(meta, today.from, today.to).toFixed(1)} pp` : "—", sub: today && today.ayahCount ? rangeLabel(meta, today.from, today.to) : "buffer day" },
          { k: "Khatm", v: `Day ${plan.finishDay}`, sub: 30 - plan.finishDay > 0 ? `${30 - plan.finishDay} spare day${30 - plan.finishDay === 1 ? "" : "s"}` : "using buffer days" },
          { k: t("streak"), v: `${app.streak.streak} ${t("days")}`, sub: `best ${best} · 1 grace day a week` },
        ].map((g) => (
          <div key={g.k} className="flex flex-col gap-[3px] rounded-lg border border-rule bg-vellum p-3">
            <Eyebrow className="!text-[10px] tracking-[1.4px]">{g.k}</Eyebrow>
            <div dir="ltr" className="text-[17px] font-semibold text-ink">{g.v}</div>
            <div className="bidi text-[11px] leading-tight text-ink-muted">{g.sub}</div>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-[19px] text-ink">{t("badges")}</h2>
          <span className="text-xs text-ink-muted">{earnedCount} of {badges.length} earned</span>
        </div>
        <ul className="grid grid-cols-5 gap-x-1.5 gap-y-3.5">
          {badges.map((b, bi) => (
            <li key={b.code} className="flex flex-col items-center gap-1.5" title={`${b.desc}${b.earned && earned[b.code] ? ` Earned ${earned[b.code]}.` : ""}`}>
              <Star
                {...mo("pop", 1.8 + bi * 0.08)}
                size={52}
                fill={b.earned ? "var(--lapis)" : "none"}
                stroke={b.earned ? "var(--gold-line)" : "var(--locked)"}
                strokeWidth={3}
                dash={b.earned ? undefined : "5 4"}
                label={`${b.title}: ${b.earned ? "earned" : `${Math.round(b.progress * 100)}% — ${b.desc}`}`}
              >
                {b.earned && (
                  <svg aria-hidden="true" viewBox="-50 -50 100 100" className="pointer-events-none absolute inset-0 size-full">
                    <circle r="22" fill="none" strokeWidth="1.5" strokeDasharray="3 2.5" className="tq-svg tq-loop" style={{ stroke: "var(--gold-line)", animation: "tq-spin 14s linear infinite" }} />
                  </svg>
                )}
                <span className="amiri text-[15px] font-bold" style={{ color: b.earned ? "var(--gold-bright)" : "var(--locked)" }}>{MARK[b.code] ?? "✦"}</span>
              </Star>
              <span className={`bidi text-center text-[11px] leading-tight ${b.earned ? "text-ink" : "text-ink-muted"}`}>{b.title}</span>
              {!b.earned && b.progress > 0 && <span className="-mt-1 text-[10px] text-ink-muted">{Math.round(b.progress * 100)}%</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col">
        <h2 className="mb-1 font-display text-[19px] text-ink">Reading log</h2>
        {app.logs.length === 0 && <p className="py-2 text-sm text-ink-muted">Nothing logged yet. Read in the app or mark what you read in your Mushaf.</p>}
        <ul className="ruled">
          {[...app.logs].reverse().slice(0, 12).map((l, li) => (
            <li key={l.id} {...(li < 4 ? mo("rise", 2.6 + li * 0.1, "flex min-h-12 items-center gap-3", { animationDuration: ".7s" }) : { className: "flex min-h-12 items-center gap-3" })}>
              <div className="w-[46px] text-xs text-ink-muted">{shortDate(l.date)}</div>
              <div className="min-w-0 flex-1 text-sm font-medium text-ink">{rangeLabel(meta, l.from, l.to)}</div>
              <div className={`eyebrow !text-[11px] !tracking-[1px] ${l.source === "mushaf" ? "text-vermillion" : "text-lapis"}`}>{l.source === "mushaf" ? "Mushaf" : "App"}</div>
              <button type="button" aria-label="Undo this entry" onClick={() => { undoLog(l.id); toast("Entry removed"); }} className="-me-1 px-2 py-3 text-xs font-semibold text-vermillion">undo</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
