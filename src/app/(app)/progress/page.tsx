"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Award, Flame, Lock, Target, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Panel, Pill, ProgressRing, SectionTitle } from "@/components/ui-kit";
import { getAchievements, undoLog } from "@/lib/actions";
import { useApp } from "@/lib/use-app";
import { useT } from "@/lib/i18n";
import { juzCompletion, longestStreak } from "@/lib/streak";
import { pagesDone, pagesIn } from "@/lib/engine/quran";
import { rangeLabel } from "@/lib/describe";
import { juzRange } from "@/lib/engine";
import { useStore } from "@/lib/store";

const AR_JUZ = ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹", "۱۰", "۱۱", "۱۲", "۱۳", "۱۴", "۱۵", "۱۶", "۱۷", "۱۸", "۱۹", "۲۰", "۲۱", "۲۲", "۲۳", "۲۴", "۲۵", "۲۶", "۲۷", "۲۸", "۲۹", "۳۰"];

export default function ProgressPage() {
  const app = useApp();
  const t = useT();
  const earned = useStore((s) => s.earned);
  const { core, plan, done, today } = app;
  const juz = useMemo(() => (core && done ? juzCompletion(core.meta, done) : []), [core, done]);
  const badges = useMemo(() => (core && done ? getAchievements() : []), [core, done, app.logs, app.todayISO]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!core || !done || !plan) return null;

  const meta = core.meta;
  const frac = app.doneCount / meta.total;
  const juzDone = juz.filter((x) => x >= 0.999).length;
  const best = longestStreak(new Set(app.logs.map((l) => l.date)), app.settings.startDate, app.todayISO);
  const plannedToDate = plan.days.filter((d) => d.dayNo < app.dayIdx).reduce((s, d) => s + d.ayahCount, 0);
  const donePages = pagesDone(meta, done);
  const plannedPages = plan.days.filter((d) => d.dayNo < app.dayIdx && d.ayahCount > 0).reduce((s, d) => s + pagesIn(meta, d.from, d.to), 0);
  const aheadPages = donePages - plannedPages;
  const khatm = juzDone === 30;

  return (
    <div className="rise space-y-4 pb-4">
      <header>
        <h1 className="font-display text-3xl text-cream">{t("progress")}</h1>
        <p className="text-sm text-muted-foreground">Gentle, private, and just between you and Allah — no leaderboards.</p>
      </header>

      {khatm && (
        <Panel className="border-gold bg-gold/15 text-center">
          <p className="font-display text-3xl text-gold">Khatm ✦</p>
          <p className="text-sm text-cream">You completed the Quran. May Allah accept it from you.</p>
        </Panel>
      )}

      <Panel className="flex items-center gap-4">
        <ProgressRing value={frac} size={124}>
          <span className="font-display text-3xl text-cream">{Math.round(frac * 100)}%</span>
          <span className="text-[10px] text-muted-foreground">of the Quran</span>
        </ProgressRing>
        <div className="space-y-1 text-sm">
          <p className="text-cream"><b className="text-gold">{juzDone}</b> of 30 paras complete</p>
          <p className="text-muted-foreground">{donePages.toFixed(0)} of 604 pages · {app.doneCount.toLocaleString()} ayahs</p>
          <p className={aheadPages >= 0 ? "text-emerald-300" : "text-amber-200"}>{aheadPages >= 0 ? `On track${aheadPages > 1 ? ` · ${aheadPages.toFixed(1)} pages ahead` : ""}` : `${(-aheadPages).toFixed(1)} pages behind schedule`}</p>
        </div>
      </Panel>

      <SectionTitle>{t("khatm_map")}</SectionTitle>
      <div className="grid grid-cols-6 gap-1.5" role="list" aria-label="Khatm map: one tile per para">
        {juz.map((f, i) => {
          const [a, b] = juzRange(meta, i + 1);
          const full = f >= 0.999;
          return (
            <Link key={i} role="listitem" href={`/reader?from=${a}&to=${Math.min(b, a + 39)}`} aria-label={`Para ${i + 1}: ${Math.round(f * 100)}%`} className={`relative grid aspect-square place-items-center overflow-hidden rounded-xl border ${full ? "border-gold shadow-[0_0_14px_rgba(212,162,76,.55)]" : "border-border"} bg-black/25`}>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#B9852F] to-[#E7C27E]" style={{ height: `${f * 100}%`, opacity: full ? 1 : 0.75 }} />
              <span className={`relative text-xs font-semibold ${full ? "text-forest" : "text-cream"}`}>{i + 1}</span>
              <span className={`urdu relative -mt-2 text-[9px] leading-none ${full ? "text-forest/70" : "text-cream/60"}`}>{AR_JUZ[i]}</span>
            </Link>
          );
        })}
      </div>

      <SectionTitle>{t("goal")}s</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Panel className="space-y-1">
          <Target className="size-5 text-gold" />
          <p className="text-xs text-muted-foreground">Daily goal</p>
          <p className="font-display text-xl text-cream">{today && today.ayahCount ? `${pagesIn(meta, today.from, today.to).toFixed(1)} pages` : "—"}</p>
          <p className="text-[11px] text-muted-foreground">{today && today.ayahCount ? rangeLabel(meta, today.from, today.to) : "buffer day"}</p>
        </Panel>
        <Panel className="space-y-1">
          <Award className="size-5 text-gold" />
          <p className="text-xs text-muted-foreground">Khatm goal</p>
          <p className="font-display text-xl text-cream">Day {plan.finishDay}</p>
          <p className="text-[11px] text-muted-foreground">{30 - plan.finishDay > 0 ? `${30 - plan.finishDay} spare day${30 - plan.finishDay === 1 ? "" : "s"}` : "using buffer days"}</p>
        </Panel>
        <Panel className="space-y-1">
          <Flame className="size-5 text-gold" />
          <p className="text-xs text-muted-foreground">{t("streak")}</p>
          <p className="font-display text-xl text-cream">{app.streak.streak} {t("days")}</p>
          <p className="text-[11px] text-muted-foreground">best {best} · 1 grace day a week</p>
        </Panel>
        <Panel className="space-y-1">
          <Award className="size-5 text-gold" />
          <p className="text-xs text-muted-foreground">Badges</p>
          <p className="font-display text-xl text-cream">{badges.filter((b) => b.earned).length} / {badges.length}</p>
          <p className="text-[11px] text-muted-foreground">earned so far</p>
        </Panel>
      </div>

      <SectionTitle>{t("badges")}</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {badges.map((b) => (
          <Panel key={b.code} className={`p-3 ${b.earned ? "border-gold/60 bg-gold/10" : "opacity-80"}`}>
            <div className="flex items-start justify-between">
              <p className="font-display text-base text-cream">{b.title}</p>
              {b.earned ? <Award className="size-4 text-gold" /> : <Lock className="size-4 text-muted-foreground" />}
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{b.desc}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/30"><div className="h-full rounded-full bg-gold" style={{ width: `${b.progress * 100}%` }} /></div>
            {b.earned && earned[b.code] && <p className="mt-1 text-[10px] text-gold-soft">earned {earned[b.code]}</p>}
          </Panel>
        ))}
      </div>

      <SectionTitle>Reading log</SectionTitle>
      <Panel className="space-y-2">
        {app.logs.length === 0 && <p className="text-sm text-muted-foreground">Nothing logged yet. Read in the app or mark what you read in your Mushaf.</p>}
        {[...app.logs].reverse().slice(0, 12).map((l) => (
          <div key={l.id} className="flex items-center gap-2 text-sm">
            <Pill tone={l.source === "mushaf" ? "gold" : "default"}>{l.source === "mushaf" ? "Mushaf" : "App"}</Pill>
            <span className="min-w-0 flex-1 truncate text-cream/90">{rangeLabel(meta, l.from, l.to)}</span>
            <span className="text-xs text-muted-foreground">{l.date.slice(5)}</span>
            <button type="button" aria-label="Undo this entry" onClick={() => { undoLog(l.id); toast("Entry removed"); }} className="text-gold"><Undo2 className="size-3.5" /></button>
          </div>
        ))}
      </Panel>
    </div>
  );
}
