"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CatchUpSheet } from "@/components/catchup-sheet";
import { BusyDialog } from "@/components/busy-dialog";
import { MarkManualDialog } from "@/components/mark-manual-dialog";
import { DayStrip } from "@/components/day-strip";
import { Diamond, Moon, Star } from "@/components/ornaments";
import { Eyebrow } from "@/components/ui-kit";
import { advanceDay, getAchievements, undoLog } from "@/lib/actions";
import { useApp } from "@/lib/use-app";
import { useT } from "@/lib/i18n";
import { pagesIn } from "@/lib/engine/quran";
import { dayStatus, prayersFn } from "@/lib/planning";
import { fmtClock, fmtDur, paraRukuLabel, rangeLabel } from "@/lib/describe";
import { fmtHours } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { useMotion } from "@/components/motion";
import { SaveAccountBanner } from "@/components/save-account-banner";

/** Hijri year of the Ramadan being planned, from the user's Day 1 (falls back to nothing if Intl lacks the calendar). */
function ramadanYear(startISO: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { year: "numeric" }).formatToParts(new Date(`${startISO}T12:00:00`));
    return parts.find((p) => p.type === "year")?.value ?? null;
  } catch {
    return null;
  }
}

export default function TodayPage() {
  const app = useApp();
  const t = useT();
  const [catchUp, setCatchUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const logs = useStore((s) => s.logs);
  const prefs = useStore((s) => s.settings.prefs);
  const mo = useMotion();

  const { core, plan, done, today, todayNo } = app;
  const prayers = useMemo(() => prayersFn(app.profile)(app.todayISO), [app.profile, app.todayISO]);
  if (!core || !plan || !done) return null;
  const meta = core.meta;
  const name = app.profile.name.split(" ")[0];
  const st = today ? dayStatus(today, done, app.dayIdx) : null;
  const countdown = todayNo < 1 ? 1 - todayNo : 0;
  const nextSession = today?.sessions.find((s) => s.from >= 0 && done.slice(s.from, s.to + 1).some((x) => !x));
  const nextBadge = getAchievements().filter((a) => !a.earned).sort((x, y) => y.progress - x.progress)[0];
  const todayLogs = logs.filter((l) => l.date === app.todayISO).slice(-3).reverse();
  const behindMsg = !!today && app.behind > 0;
  const year = ramadanYear(app.settings.startDate);
  const sessionsDone = today ? today.sessions.filter((x) => x.from >= 0 && done.slice(x.from, x.to + 1).every((v) => v)).length : 0;
  const sessionCount = today?.sessions.length ?? 0;
  const moonDay = Math.max(1, Math.min(30, todayNo));

  return (
    <div className="flex flex-col gap-4 pb-4">
      <header {...mo("fade", 0, "flex items-start justify-between gap-3")}>
        <div className="flex flex-col gap-1">
          {today && year && <Eyebrow tone="vermillion">{app.dayIdx} Ramadan {year}</Eyebrow>}
          <p className="text-base text-ink">{t("welcome")}{name ? <>, <span className="font-semibold">{name}</span></> : ""}</p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {app.streak.streak > 0 && (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-gold px-2.5 text-[13px] font-semibold text-ink">
              <Star size={14} fill="var(--gold)" stroke="var(--gold)" strokeWidth={0} className="tq-loop" style={{ animation: "tq-spin 16s linear infinite" }} /> {app.streak.streak} {t("days")}
            </span>
          )}
          {app.isDemo && <span className="text-[11px] text-ink-muted">demo account</span>}
        </div>
      </header>

      <SaveAccountBanner />

      {/* hero */}
      <section {...mo("rise", 0.1, "relative rounded-lg bg-lapis px-[18px] pb-[18px] pt-5 text-on-lapis", { animationDuration: ".9s" })} aria-label={t("today_target")}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-1.5 rounded-sm border border-gold-line" />
        {today && st && today.ayahCount > 0 ? (
          <>
            <div className="relative flex items-center gap-4">
              <Moon day={moonDay} label={`Moon on night ${moonDay} of Ramadan`} wax={mo.entering} spin />
              <div {...mo("rise", 0.45, "flex min-w-0 flex-col gap-0.5")}>
                <div className="font-display text-[32px] font-semibold leading-[1.05]">
                  {t("day")} {app.dayIdx} <span className="text-xl font-normal text-on-lapis-muted">{t("of30")}</span>
                </div>
                <div className="bidi mt-1 text-[15px] font-medium">{pagesIn(meta, today.from, today.to).toFixed(1)} {t("pages")} · {fmtDur(today.minutes)}</div>
                <div className="text-[13px] text-gold-bright">{rangeLabel(meta, today.from, today.to)}</div>
                <div className="text-xs text-on-lapis-muted">{paraRukuLabel(meta, today.from, today.to)}</div>
              </div>
            </div>
            <div className="relative mt-4 flex items-center gap-2 border-t border-dashed border-gold-line/60 pt-3.5">
              <div className="flex-1 text-xs text-on-lapis-muted">Today&apos;s sittings · {sessionsDone} of {sessionCount} done</div>
              <div className="flex gap-1.5" aria-hidden="true">
                {today.sessions.map((x, i) => (
                  <Diamond key={i} {...mo("pop", 0.9 + i * 0.12, undefined, { animationDuration: ".6s" })} filled={x.from >= 0 && done.slice(x.from, x.to + 1).every((v) => v)} />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="relative flex items-center gap-4">
            <Moon day={moonDay} label={`Moon on night ${moonDay} of Ramadan`} wax={mo.entering} spin />
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight">{app.finished ? "Your 30-day plan has ended" : countdown ? "Your plan is ready" : "Nothing scheduled today"}</p>
              <p className="mt-1 text-[13px] text-on-lapis-muted">{app.finished ? "Review your progress or keep reading at your own pace." : countdown ? `Your first reading is in ${countdown} days. Open Plan to preview Day 1.` : "This is a buffer day — a little slack so life can happen."}</p>
            </div>
          </div>
        )}
      </section>

      {behindMsg && (
        <div {...mo("rise", 0.3, "flex items-start gap-3 border-y border-vermillion bg-vellum py-3.5 ps-3 pe-3.5")}>
          <div aria-hidden="true" className="amiri tq-loop text-[26px] leading-none text-vermillion" style={{ animation: "tq-spin 40s linear infinite" }}>۞</div>
          <div className="flex flex-1 flex-col gap-1.5">
            <p className="text-[15px] font-semibold text-ink">{t("behind")} by ~{Math.max(1, Math.round(app.behindPages))} pages</p>
            <p className="text-[13px] leading-snug text-ink-muted">Review catch-up options and estimated finish dates.</p>
            <button type="button" onClick={() => setCatchUp(true)} className="w-fit py-1 text-start text-sm font-semibold text-vermillion hover:text-vermillion-deep">
              {t("catch_up")} →
            </button>
          </div>
        </div>
      )}

      {/* your day */}
      <section {...mo("rise", 0.45, "flex flex-col gap-2.5")} aria-label="Your day">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-[19px] text-ink">Your day</h2>
          <span className="text-xs text-ink-muted">Sehri to Taraweeh</span>
        </div>
        <DayStrip
          mo={mo}
          {...prayers}
          sehriLead={prefs.sehriLead}
          taraweeh={prefs.taraweeh ? { start: prayers.isha + prefs.taraweehOffset, end: prayers.isha + prefs.taraweehOffset + prefs.taraweehDuration } : null}
          sessions={(today?.sessions ?? []).filter((x) => x.from >= 0).map((x) => ({ start: x.start, end: x.end }))}
          labels={{ fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", isha: "Isha", iftar: "Iftar", taraweeh: "Taraweeh", sehri: "Sehri" }}
        />
      </section>

      {nextSession && today && (
        <section {...mo("rise", 0.6, "flex flex-col gap-3 rounded-lg border border-rule bg-vellum p-4")}>
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>{t("next_session")}</Eyebrow>
            <div dir="ltr" className="text-[13px] font-medium text-ink">{fmtClock(nextSession.start)} – {fmtClock(nextSession.end)}</div>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-display text-[22px] leading-tight text-ink">{rangeLabel(meta, nextSession.from, nextSession.to)}</p>
            </div>
            <p className="text-[13px] text-ink-muted">{paraRukuLabel(meta, nextSession.from, nextSession.to)} · {pagesIn(meta, nextSession.from, nextSession.to).toFixed(1)} {t("pages")}</p>
          </div>
          <div className="flex gap-2">
            <Link href={`/reader?from=${nextSession.from}&to=${nextSession.to}`} className="flex-1 !no-underline">
              <Button className="h-12 w-full">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--gold-bright)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5z" /><path d="M12 6v13" /></svg>
                {t("start_reading")}
              </Button>
            </Link>
            <Button variant="outline" className="h-12 flex-1 text-sm" onClick={() => setManual(true)}>{t("read_in_mushaf")}</Button>
          </div>
        </section>
      )}

      {today && today.sessions.length > 0 && (
        <section className="flex flex-col">
          <h2 className="mb-1.5 font-display text-[19px] text-ink">Today&apos;s sittings</h2>
          <ul className="ruled">
            {today.sessions.map((s, i) => {
              const total = s.to - s.from + 1;
              const d = done.slice(s.from, s.to + 1).reduce((a, b) => a + b, 0);
              const complete = d >= total;
              return (
                <li key={i} {...mo("rise", 0.8 + i * 0.1, "flex min-h-[60px] items-center gap-3", { animationDuration: ".7s" })}>
                  <Star {...mo("pop", 0.8 + i * 0.1, undefined, { animationDuration: ".7s" })} size={30} fill={complete ? "var(--gold)" : "none"} stroke="var(--gold)" label={complete ? `Sitting ${i + 1}, done` : undefined}>
                    <span className="text-xs font-semibold text-ink">{i + 1}</span>
                  </Star>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="text-[15px] font-semibold text-ink">{rangeLabel(meta, s.from, s.to)}</p>
                    <p className="text-xs text-ink-muted">{fmtClock(s.start)} – {fmtClock(s.end)} · {s.kind.replace("_", " ")}</p>
                  </div>
                  {complete ? (
                    <span className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Done</span>
                  ) : (
                    <Link href={`/reader?from=${s.from}&to=${s.to}`} className="px-1 py-3 text-sm font-semibold">Read</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div {...mo("rise", 1.2, "grid grid-cols-2 gap-2")}>
        <button type="button" onClick={() => setBusy(true)} className="flex flex-col gap-1 rounded-lg border border-rule p-3.5 text-start">
          <Eyebrow className="!text-[11px] tracking-[1.6px]">Life happens</Eyebrow>
          <span className="text-[15px] font-semibold text-ink">{t("busy_day")}</span>
          <span className="text-xs text-ink-muted">e.g. a wedding</span>
        </button>
        <button type="button" onClick={() => setCatchUp(true)} className="flex flex-col gap-1 rounded-lg border border-rule p-3.5 text-start">
          <Eyebrow className="!text-[11px] tracking-[1.6px]">Fell behind</Eyebrow>
          <span className="text-[15px] font-semibold text-ink">{t("catch_up")}</span>
          <span className="text-xs text-ink-muted">see options</span>
        </button>
      </div>
      {app.isDemo && (
        <Button variant="ghost" className="w-full text-xs text-ink-muted" onClick={() => { advanceDay(1); toast("Jumped to tomorrow (demo time-travel). Unread days now count as missed."); }}>
          Demo: skip to the next day
        </Button>
      )}

      <p className="text-center text-xs leading-relaxed text-ink-muted">
        {app.streak.graceUsed ? "A grace day kept your streak alive. " : "One missed day a week is forgiven. "}
        {nextBadge ? `Next badge: ${nextBadge.title} (${Math.round(nextBadge.progress * 100)}%)` : "All badges earned!"}{" · "}
        <Link href="/progress" className="underline underline-offset-2">Details</Link>
        <br />
        Overall: {app.doneCount.toLocaleString()} of {meta.total.toLocaleString()} ayahs · {fmtHours(plan.requiredMin)} planned · finishing day {plan.finishDay}
      </p>

      {todayLogs.length > 0 && (
        <ul className="ruled">
          {todayLogs.map((l) => (
            <li key={l.id} className="flex min-h-11 items-center justify-between gap-2 text-xs text-ink-muted">
              <span>Logged {rangeLabel(meta, l.from, l.to)} ({l.source === "mushaf" ? "Mushaf" : "in-app"})</span>
              <button type="button" className="py-2 font-semibold text-vermillion" onClick={() => { undoLog(l.id); toast("Undone"); }}>undo</button>
            </li>
          ))}
        </ul>
      )}

      <CatchUpSheet open={catchUp} onOpenChange={setCatchUp} />
      <BusyDialog open={busy} onOpenChange={setBusy} onDone={() => setCatchUp(true)} />
      <MarkManualDialog open={manual} onOpenChange={setManual} defaultFrom={nextSession?.from} defaultTo={nextSession?.to} />
    </div>
  );
}
