"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Eyebrow } from "@/components/ui-kit";
import { Star } from "@/components/ornaments";
import { useMotion } from "@/components/motion";
import { getCtx, rebuildPlan } from "@/lib/actions";
import { useApp } from "@/lib/use-app";
import { pagesIn } from "@/lib/engine/quran";
import { daysFrom, dayStatus, remainingAtoms, type DayStatus } from "@/lib/planning";
import { feasibilitySuggestions, fmtHours, type PlannedDay } from "@/lib/engine";
import { fmtClock, fmtDur, paraRukuLabel, rangeLabel } from "@/lib/describe";
import { useStore } from "@/lib/store";
import { buildICS, downloadText } from "@/lib/ics";
import { downloadPlanPdf } from "@/lib/pdf";
import { useTimesCtx } from "@/lib/use-times";

/** How each day's star is drawn. `tone` is the number colour. */
function starStyle(status: DayStatus, isToday: boolean, isBuffer: boolean) {
  if (isToday) return { fill: "var(--lapis)", stroke: "var(--gold-line)", sw: 3, dash: undefined, half: undefined, ink: "var(--on-lapis)" };
  if (status === "done") return { fill: "var(--gold)", stroke: "var(--gold)", sw: 2, dash: undefined, half: undefined, ink: "var(--ink)" };
  if (status === "partial") return { fill: "var(--vellum)", stroke: "var(--gold)", sw: 3, dash: undefined, half: "var(--gold-wash)", ink: "var(--ink)" };
  if (status === "missed") return { fill: "none", stroke: "var(--vermillion)", sw: 3, dash: undefined, half: undefined, ink: "var(--vermillion)" };
  if (isBuffer || status === "rest") return { fill: "none", stroke: "var(--gold-text)", sw: 2.5, dash: "5 4", half: undefined, ink: "var(--gold-text)" };
  return { fill: "none", stroke: "var(--locked)", sw: 2, dash: undefined, half: undefined, ink: "var(--ink-muted)" };
}

const STATUS_LABEL: Record<DayStatus, string> = { done: "Done", partial: "Partial", missed: "Missed", pending: "", rest: "Buffer" };

export default function PlanPage() {
  const app = useApp();
  const mode = useStore((s) => s.settings.mode);
  const set = useStore((s) => s.set);
  const settings = useStore((s) => s.settings);
  const [sel, setSel] = useState<PlannedDay | null>(null);
  const mo = useMotion();
  const times = useTimesCtx();
  const routines = useStore((s) => s.routines);
  const [pdfBusy, setPdfBusy] = useState(false);
  const { core, plan, done } = app;

  const suggestions = useMemo(() => {
    if (!core || !plan || !done || plan.status === "comfortable") return [];
    return feasibilitySuggestions({ index: core.index, weights: core.weights, atoms: remainingAtoms(done), mode: settings.mode, lang: app.profile.transLang, speed: settings.speed, days: daysFrom(getCtx(), Math.min(app.dayIdx, 30)), prefs: settings.prefs, granularity: settings.granularity });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, plan, done, settings, app.dayIdx]);

  if (!core || !plan || !done) return null;
  const meta = core.meta;
  const stat = (d: PlannedDay) => dayStatus(d, done, app.dayIdx);
  const statusWord = plan.status === "comfortable" ? "Comfortable" : plan.status === "tight" ? "Tight" : "Doesn't fit";
  const scale = Math.max(plan.requiredMin, plan.capacityMin, 1);
  const needsPct = Math.min(100, (plan.requiredMin / scale) * 100);
  const havePct = Math.min(100, (plan.capacityMin / scale) * 100);

  return (
    <div className="flex flex-col gap-[18px] pb-4">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[27px] leading-[1.1] text-ink">Your 30-day plan</h1>
          <p className="text-[13px] text-ink-muted">Version {plan.version} · {plan.mode === "recitation" ? "Recitation" : plan.mode === "tarjuma" ? "With Tarjuma" : "Tarjuma + Tafseer"} · by {plan.granularity}</p>
        </div>
        <Button variant="outline" size="sm" className="shrink-0" onClick={() => { rebuildPlan("Manual rebuild"); toast.success("Plan rebuilt from today"); }}>
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 0 0-14.5-4.5M4 13a8 8 0 0 0 14.5 4.5" /><path d="M5 3v4h4M19 21v-4h-4" /></svg>
          Re-plan
        </Button>
      </header>

      {/* Will it fit? */}
      <section {...mo("rise", 0.1, "rounded-lg border border-rule bg-vellum p-4")}>
        <div className="flex items-center gap-4">
          <div className="flex flex-1 flex-col gap-2.5">
            <Eyebrow>Will it fit?</Eyebrow>
            <div className="flex flex-col gap-1.5" dir="ltr">
              <div className="flex items-center gap-2">
                <div className="w-[58px] shrink-0 text-xs text-ink-muted">Needs</div>
                <div {...mo("grow", 0.5, "h-3 rounded-[1px] bg-gold", { width: `${needsPct * 0.62}%`, animationDuration: "1.1s" })} />
                <div className="text-xs font-semibold">{fmtHours(plan.requiredMin)}</div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-[58px] shrink-0 text-xs text-ink-muted">You have</div>
                <div {...mo("grow", 0.35, "box-border h-3 rounded-[1px] border-[1.5px] border-lapis", { width: `${havePct * 0.62}%`, animationDuration: "1.1s" })} />
              </div>
              <div className="flex items-center gap-2">
                <div className="w-[58px] shrink-0" />
                <div className="text-xs font-semibold text-lapis">{fmtHours(plan.capacityMin)} usable</div>
              </div>
            </div>
            <ul className="text-xs leading-snug text-ink-muted">
              {plan.explanation.slice(1).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
          <div {...mo("stamp", 1.3, "relative size-[84px] shrink-0 text-vermillion", { transform: "rotate(-8deg)" })} role="img" aria-label={`${statusWord}, ${Number.isFinite(plan.load) ? Math.round(plan.load * 100) : "over 100"}% of your time`}>
            <svg aria-hidden="true" viewBox="0 0 78 78" preserveAspectRatio="xMidYMid meet" className="absolute inset-0">
              <circle cx="39" cy="39" r="36" fill="none" strokeWidth="2" style={{ stroke: "currentColor" }} />
              <circle cx="39" cy="39" r="30" fill="none" strokeWidth="0.8" strokeDasharray="2 2.5" style={{ stroke: "currentColor" }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="font-display text-xl font-semibold leading-none">{Number.isFinite(plan.load) ? Math.round(plan.load * 100) : "∞"}%</div>
              <div className="mt-0.5 text-center max-w-[58px] text-[8px] font-semibold uppercase leading-tight tracking-normal">{statusWord}</div>
            </div>
          </div>
        </div>
        {suggestions.length > 0 && (
          <div className="mt-3 flex flex-col gap-2 border-t border-dotted border-gold pt-3">
            <p className="text-sm font-semibold text-gold-text">To make it fit</p>
            {suggestions.map((sg) => (
              <div key={sg.id} className="text-sm">
                <p className="text-ink">{sg.title}</p>
                <p className="text-xs text-ink-muted">{sg.detail}</p>
              </div>
            ))}
            {mode !== "recitation" && (
              <Button size="sm" variant="outline" className="self-start" onClick={() => { set({ settings: { ...settings, mode: mode === "tafsir" ? "tarjuma" : "recitation" } }); rebuildPlan("Switched to a lighter goal"); toast.success("Switched to a lighter goal"); }}>
                Switch to a lighter goal
              </Button>
            )}
          </div>
        )}
      </section>

      {/* calendar */}
      <section className="flex flex-col gap-2.5">
        <div {...mo("fade", 0.3, "flex items-baseline justify-between")}>
          <h2 className="font-display text-[19px] text-ink">Khatm calendar</h2>
          <span className="text-xs text-ink-muted">One star per day</span>
        </div>
        <ul className="grid grid-cols-6 gap-1.5" aria-label="30-day calendar">
          {plan.days.map((d) => {
            const s = stat(d);
            const isToday = d.dayNo === app.todayNo;
            const st = starStyle(s.status, isToday, d.isBuffer);
            const oddLast10 = d.dayNo >= 21 && d.dayNo % 2 === 1;
            return (
              <li key={d.dayNo} className="flex justify-center">
                <button type="button" onClick={() => setSel(d)} className="rounded-md" aria-label={`Day ${d.dayNo}: ${isToday ? "today" : d.isBuffer && s.status === "pending" ? "buffer" : s.status}`} aria-current={isToday ? "date" : undefined}>
                  <Star
                    size={56}
                    fill={st.fill}
                    stroke={st.stroke}
                    strokeWidth={st.sw}
                    dash={st.dash}
                    halfFill={st.half}
                    pulse={isToday ? { stroke: "var(--lapis)", delay: 2.4 } : undefined}
                    {...(() => {
                      const delay = 0.4 + d.dayNo * 0.045;
                      return {
                        svgClass: mo.entering ? "tq-pop" : undefined,
                        svgStyle: mo.entering ? ({ "--d": `${delay}s`, animationDuration: ".6s" } as React.CSSProperties) : undefined,
                        childClass: mo.entering ? "tq-fade" : undefined,
                        childStyle: mo.entering ? ({ "--d": `${delay}s`, animationDuration: ".5s" } as React.CSSProperties) : undefined,
                      };
                    })()}
                  >
                    <span className="text-sm font-semibold leading-none" style={{ color: st.ink }}>{d.dayNo}</span>
                    {oddLast10 && <span className="mt-0.5 text-[8px] leading-none text-gold-text" style={isToday ? { color: "var(--gold-bright)" } : undefined}>☾</span>}
                  </Star>
                </button>
              </li>
            );
          })}
        </ul>
        <ul {...mo("fade", 1.8, "flex flex-wrap gap-x-3.5 gap-y-1.5 text-[11px] text-ink-muted", { animationDuration: "1s" })}>
          <li className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 bg-gold" />Done</li>
          <li className="flex items-center gap-1.5"><span className="box-border size-2.5 rotate-45 border-[1.5px] border-gold bg-gold-wash" />Partial</li>
          <li className="flex items-center gap-1.5"><span className="box-border size-2.5 rotate-45 border-[1.5px] border-vermillion" />Missed</li>
          <li className="flex items-center gap-1.5"><span className="size-2.5 rotate-45 bg-lapis" />Today</li>
          <li className="flex items-center gap-1.5"><span className="box-border size-2.5 rotate-45 border-[1.5px] border-dashed border-gold-text" />Buffer</li>
          <li className="flex items-center gap-1.5"><span className="text-gold-text">☾</span>Odd night, last ten</li>
        </ul>
      </section>

      <section className="flex flex-col">
        <h2 className="mb-1 font-display text-[19px] text-ink">Day by day</h2>
        <ul className="ruled">
          {plan.days.filter((d) => d.ayahCount > 0).map((d, ri) => {
            const s = stat(d);
            const isToday = d.dayNo === app.todayNo;
            const tag = isToday ? "Today" : d.overCapacity ? "Over" : STATUS_LABEL[s.status];
            const numInk = isToday ? "text-lapis" : s.status === "missed" ? "text-vermillion" : s.status === "pending" ? "text-ink-muted" : "text-ink";
            const tagInk = isToday ? "text-lapis" : s.status === "missed" || d.overCapacity ? "text-vermillion" : "text-ink-muted";
            return (
              <li key={d.dayNo} {...(ri < 3 ? mo("rise", 1.9 + ri * 0.1, isToday ? "-mx-2 bg-wash-row px-2" : "", { animationDuration: ".7s" }) : { className: isToday ? "-mx-2 bg-wash-row px-2" : "" })}>
                <button type="button" onClick={() => setSel(d)} className="flex min-h-[60px] w-full items-center gap-3 text-start">
                  <span className={`w-[34px] font-display text-xl font-semibold ${numInk}`}>{d.dayNo}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[15px] leading-snug font-semibold text-ink">{rangeLabel(meta, d.from, d.to)}</span>
                    <span className="text-xs text-ink-muted">{pagesIn(meta, d.from, d.to).toFixed(1)} pages · {fmtDur(d.minutes)} · {d.sessions.length} sitting{d.sessions.length === 1 ? "" : "s"}</span>
                  </span>
                  {tag && <span className={`eyebrow !text-[11px] !tracking-[1px] ${tagInk}`}>{tag}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col">
        <h2 className="mb-1 font-display text-[19px] text-ink">History</h2>
        <ul className="ruled text-xs text-ink-muted">
          {[...plan.history].reverse().slice(0, 6).map((h) => (
            <li key={h.version} className="py-2">v{h.version} · {new Date(h.at).toLocaleDateString()} · {h.reason}</li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <Link href="/routines" className="!no-underline"><Button variant="outline" className="h-[46px] w-full text-sm">My week &amp; routines</Button></Link>
        <Button variant="outline" className="h-[46px] text-sm" disabled={pdfBusy} onClick={async () => { setPdfBusy(true); try { await downloadPlanPdf({ name: app.profile.name || undefined, times, prefs: settings.prefs, routines, plan, meta }); toast.success("PDF saved to your downloads"); } catch { toast.error("Could not make the PDF"); } finally { setPdfBusy(false); } }}>
          {pdfBusy ? "Making PDF…" : "Download PDF"}
        </Button>
        <Button variant="outline" className="col-span-2 h-[46px] text-sm" onClick={() => { downloadText("tilawiq-ramadan.ics", buildICS({ plan, meta, fromDay: 1, leadMin: 10 })); toast.success("Calendar file downloaded"); }}>
          Add every sitting to my calendar
        </Button>
      </div>

      <Sheet open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <SheetContent side="bottom" className="mx-auto max-h-[85dvh] max-w-[480px] overflow-y-auto border-t border-gold bg-vellum px-4 pb-8 pt-5">
          {sel && (
            <>
              <SheetHeader className="p-0 text-start">
                <SheetTitle className="font-display text-2xl text-ink">Day {sel.dayNo} · {sel.date}</SheetTitle>
                <SheetDescription className="text-ink-muted">{sel.ayahCount ? `${rangeLabel(meta, sel.from, sel.to)} — ${paraRukuLabel(meta, sel.from, sel.to)}` : "Buffer day — nothing scheduled."}</SheetDescription>
              </SheetHeader>
              <ul className="ruled mt-3">
                {sel.sessions.map((s, i) => (
                  <li key={i} className="flex flex-col gap-1 py-3">
                    <div className="flex items-center justify-between text-sm text-ink">
                      <span className="font-semibold">{fmtClock(s.start)} – {fmtClock(s.end)}</span>
                      <Eyebrow className="!text-[11px] !tracking-[1px]">{s.kind.replace("_", " ")}</Eyebrow>
                    </div>
                    <p className="text-sm text-ink">{rangeLabel(meta, s.from, s.to)}</p>
                    <Link href={`/reader?from=${s.from}&to=${s.to}`} className="w-fit py-1 text-xs font-semibold">Open in reader</Link>
                  </li>
                ))}
              </ul>
              {sel.ayahCount > 0 && sel.sessions.length === 0 && <p className="mt-3 text-sm text-vermillion">No free window found for this day — tap “Busy day?” on Today to adjust, or lower your routine load.</p>}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
