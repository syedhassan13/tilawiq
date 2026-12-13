"use client";
import Link from "next/link";
import { useState } from "react";
import { BookOpen, CalendarPlus, CheckCircle2, Clock, FastForward, Flame, HandHeart, Moon, PenLine, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CatchUpSheet } from "@/components/catchup-sheet";
import { BusyDialog } from "@/components/busy-dialog";
import { MarkManualDialog } from "@/components/mark-manual-dialog";
import { Panel, Pill, ProgressRing, SectionTitle } from "@/components/ui-kit";
import { advanceDay, getAchievements, undoLog } from "@/lib/actions";
import { useApp } from "@/lib/use-app";
import { useT } from "@/lib/i18n";
import { pagesIn } from "@/lib/engine/quran";
import { dayStatus } from "@/lib/planning";
import { fmtClock, fmtDur, paraRukuLabel, rangeLabel } from "@/lib/describe";
import { fmtHours } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { SaveAccountBanner } from "@/components/save-account-banner";

export default function TodayPage() {
  const app = useApp();
  const t = useT();
  const [catchUp, setCatchUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const logs = useStore((s) => s.logs);

  const { core, plan, done, today, todayNo } = app;
  if (!core || !plan || !done) return null;
  const meta = core.meta;
  const name = app.profile.name.split(" ")[0];
  const st = today ? dayStatus(today, done, app.dayIdx) : null;
  const countdown = todayNo < 1 ? 1 - todayNo : 0;
  const nextSession = today?.sessions.find((s) => s.from >= 0 && done.slice(s.from, s.to + 1).some((x) => !x));
  const nextBadge = getAchievements().filter((a) => !a.earned).sort((x, y) => y.progress - x.progress)[0];
  const todayLogs = logs.filter((l) => l.date === app.todayISO).slice(-3).reverse();
  const behindMsg = app.behind > 0;

  return (
    <div className="rise space-y-4 pb-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{t("welcome")}{name ? `, ${name}` : ""}</p>
          <h1 className="font-display text-3xl text-cream">{countdown ? `Ramadan in ${countdown} day${countdown > 1 ? "s" : ""}` : app.finished ? "Ramadan complete" : `${t("day")} ${app.todayNo} ${t("of30")}`}</h1>
        </div>
        <div className="flex flex-col items-end gap-1">
          {app.streak.streak > 0 && <Pill tone="gold"><Flame className="size-3.5" /> {app.streak.streak} {t("days")}</Pill>}
          {app.isDemo && <Pill>demo account</Pill>}
        </div>
      </header>

      <SaveAccountBanner />

      {behindMsg && (
        <button type="button" onClick={() => setCatchUp(true)} className="pulse-gold flex w-full items-center gap-3 rounded-2xl border border-gold/60 bg-gold/10 p-3.5 text-start">
          <HandHeart className="size-7 shrink-0 text-gold" />
          <span className="flex-1">
            <span className="block font-display text-lg text-cream">{t("behind")} by ~{Math.max(1, Math.round(app.behindPages))} pages</span>
            <span className="block text-xs text-muted-foreground">No worries — see 3 gentle ways to catch up. You can still finish by day 30.</span>
          </span>
          <span className="text-sm font-semibold text-gold">{t("catch_up")} →</span>
        </button>
      )}

      {today && st && today.ayahCount > 0 ? (
        <Panel className="flex items-center gap-4">
          <ProgressRing value={st.frac} size={112}>
            <span className="font-display text-2xl text-cream">{Math.round(st.frac * 100)}%</span>
            <span className="text-[10px] text-muted-foreground">today</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-gold">{t("today_target")}</p>
            <p className="font-display text-xl leading-tight text-cream">{pagesIn(app.core!.meta, today.from, today.to).toFixed(1)} {t("pages")} · {fmtDur(today.minutes)}</p>
            <p className="mt-1 text-sm text-cream/90">{rangeLabel(meta, today.from, today.to)}</p>
            <p className="text-xs text-muted-foreground">{paraRukuLabel(meta, today.from, today.to)}</p>
          </div>
        </Panel>
      ) : (
        <Panel className="text-center">
          <Moon className="mx-auto size-8 text-gold" />
          <p className="mt-1 font-display text-xl text-cream">{countdown ? "Your plan is ready" : "Nothing scheduled today"}</p>
          <p className="text-sm text-muted-foreground">{countdown ? "Your first reading is on Day 1. Tap the plan to preview it." : "This is a buffer day — a little slack so life can happen."}</p>
        </Panel>
      )}

      {nextSession && today && (
        <Panel>
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-wide text-gold">{t("next_session")}</p>
            <Pill><Clock className="size-3" /> {fmtClock(nextSession.start)} – {fmtClock(nextSession.end)}</Pill>
          </div>
          <p className="mt-1 font-display text-xl text-cream">{rangeLabel(meta, nextSession.from, nextSession.to)}</p>
          <p className="text-xs text-muted-foreground">{paraRukuLabel(meta, nextSession.from, nextSession.to)} · {pagesIn(meta, nextSession.from, nextSession.to).toFixed(1)} {t("pages")}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href={`/reader?from=${nextSession.from}&to=${nextSession.to}`}>
              <Button className="h-11 w-full font-semibold"><BookOpen className="me-1 size-4" /> {t("start_reading")}</Button>
            </Link>
            <Button variant="outline" className="h-11 border-gold/40 text-gold-soft" onClick={() => setManual(true)}>
              <PenLine className="me-1 size-4" /> {t("read_in_mushaf")}
            </Button>
          </div>
        </Panel>
      )}

      {today && today.sessions.length > 0 && (
        <>
          <SectionTitle>Today&apos;s sessions</SectionTitle>
          <ul className="space-y-2">
            {today.sessions.map((s, i) => {
              const total = s.to - s.from + 1;
              const d = done.slice(s.from, s.to + 1).reduce((a, b) => a + b, 0);
              const complete = d >= total;
              return (
                <li key={i} className={`flex items-center gap-3 rounded-xl border p-3 ${complete ? "border-emerald-400/30 bg-emerald-500/10" : "border-border bg-card/70"}`}>
                  {complete ? <CheckCircle2 className="size-5 text-emerald-300" /> : <span className="grid size-5 place-items-center rounded-full border border-gold/50 text-[10px] text-gold">{i + 1}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-cream">{rangeLabel(meta, s.from, s.to)}</p>
                    <p className="text-xs text-muted-foreground">{fmtClock(s.start)} – {fmtClock(s.end)} · {s.kind.replace("_", " ")}</p>
                  </div>
                  {!complete && (
                    <Link href={`/reader?from=${s.from}&to=${s.to}`} className="text-xs font-medium text-gold underline underline-offset-2">Read</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <SectionTitle>Life happens</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-14 justify-start gap-2 border-border bg-card/70" onClick={() => setBusy(true)}>
          <CalendarPlus className="size-5 text-gold" /> <span className="text-start leading-tight">{t("busy_day")}<span className="block text-[11px] text-muted-foreground">e.g. a wedding</span></span>
        </Button>
        <Button variant="outline" className="h-14 justify-start gap-2 border-border bg-card/70" onClick={() => setCatchUp(true)}>
          <HandHeart className="size-5 text-gold" /> <span className="text-start leading-tight">{t("catch_up")}<span className="block text-[11px] text-muted-foreground">see options</span></span>
        </Button>
      </div>
      {app.isDemo && (
        <Button variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => { advanceDay(1); toast("Jumped to tomorrow (demo time-travel). Unread days now count as missed."); }}>
          <FastForward className="me-1 size-4" /> Demo: skip to the next day
        </Button>
      )}

      <Panel className="flex items-center gap-3">
        <Flame className="size-8 text-gold" />
        <div className="flex-1">
          <p className="font-display text-lg text-cream">{t("streak")}: {app.streak.streak} {t("days")}</p>
          <p className="text-xs text-muted-foreground">{app.streak.graceUsed ? "A grace day kept your streak alive. " : "One missed day a week is forgiven. "}{nextBadge ? `Next badge: ${nextBadge.title} (${Math.round(nextBadge.progress * 100)}%)` : "All badges earned!"}</p>
        </div>
        <Link href="/progress" className="text-xs text-gold underline underline-offset-2">Details</Link>
      </Panel>

      <p className="px-1 text-center text-xs text-muted-foreground">
        Overall: {app.doneCount.toLocaleString()} of {meta.total.toLocaleString()} ayahs · {fmtHours(plan.requiredMin)} planned · finishing day {plan.finishDay}
      </p>

      {todayLogs.length > 0 && (
        <div className="space-y-1 px-1">
          {todayLogs.map((l) => (
            <div key={l.id} className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Logged {rangeLabel(meta, l.from, l.to)} ({l.source === "mushaf" ? "Mushaf" : "in-app"})</span>
              <button type="button" className="inline-flex items-center gap-1 text-gold" onClick={() => { undoLog(l.id); toast("Undone"); }}>
                <Undo2 className="size-3" /> undo
              </button>
            </div>
          ))}
        </div>
      )}

      <CatchUpSheet open={catchUp} onOpenChange={setCatchUp} />
      <BusyDialog open={busy} onOpenChange={setBusy} onDone={() => setCatchUp(true)} />
      <MarkManualDialog open={manual} onOpenChange={setManual} defaultFrom={nextSession?.from} defaultTo={nextSession?.to} />
    </div>
  );
}
