"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LoadMeter, Panel, Pill, SectionTitle } from "@/components/ui-kit";
import { Chip } from "@/components/form";
import { getCtx, rebuildPlan } from "@/lib/actions";
import { useApp } from "@/lib/use-app";
import { pagesIn } from "@/lib/engine/quran";
import { daysFrom, dayStatus, remainingAtoms, type DayStatus } from "@/lib/planning";
import { feasibilitySuggestions, fmtHours, type PlannedDay } from "@/lib/engine";
import { fmtClock, fmtDur, paraRukuLabel, rangeLabel } from "@/lib/describe";
import { useStore } from "@/lib/store";
import { buildICS, downloadText } from "@/lib/ics";

const TONE: Record<DayStatus, string> = {
  done: "bg-gold text-forest border-gold",
  partial: "bg-gold/35 text-cream border-gold/60",
  missed: "bg-red-500/25 text-red-100 border-red-400/50",
  pending: "bg-black/20 text-cream border-border",
  rest: "bg-transparent text-muted-foreground border-dashed border-border",
};

export default function PlanPage() {
  const app = useApp();
  const mode = useStore((s) => s.settings.mode);
  const set = useStore((s) => s.set);
  const settings = useStore((s) => s.settings);
  const [sel, setSel] = useState<PlannedDay | null>(null);
  const { core, plan, done } = app;

  const suggestions = useMemo(() => {
    if (!core || !plan || !done || plan.status === "comfortable") return [];
    return feasibilitySuggestions({ index: core.index, weights: core.weights, atoms: remainingAtoms(done), mode: settings.mode, lang: app.profile.transLang, speed: settings.speed, days: daysFrom(getCtx(), Math.min(app.dayIdx, 30)), prefs: settings.prefs, granularity: settings.granularity });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, plan, done, settings, app.dayIdx]);

  if (!core || !plan || !done) return null;
  const meta = core.meta;
  const stat = (d: PlannedDay) => dayStatus(d, done, app.dayIdx);
  const tone = plan.status === "comfortable" ? "good" : plan.status === "tight" ? "warn" : "bad";

  return (
    <div className="rise space-y-4 pb-4">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-3xl text-cream">Your 30-day plan</h1>
          <p className="text-sm text-muted-foreground">Version {plan.version} · {plan.mode === "recitation" ? "Recitation" : plan.mode === "tarjuma" ? "With Tarjuma" : "Tarjuma + Tafseer"} · by {plan.granularity}</p>
        </div>
        <Button size="icon" variant="outline" aria-label="Rebuild plan" onClick={() => { rebuildPlan("Manual rebuild"); toast.success("Plan rebuilt from today"); }}>
          <RefreshCw className="size-4" />
        </Button>
      </header>

      <Panel>
        <div className="mb-3 flex items-center justify-between">
          <p className="font-display text-lg text-cream">Feasibility</p>
          <Pill tone={tone}>{plan.status === "comfortable" ? "Comfortable" : plan.status === "tight" ? "Tight" : "Doesn't fit"} · {Number.isFinite(plan.load) ? Math.round(plan.load * 100) : "∞"}%</Pill>
        </div>
        <LoadMeter load={plan.load} status={plan.status} />
        <p className="mt-3 text-sm text-cream">
          Needs <b className="text-gold">{fmtHours(plan.requiredMin)}</b>, you have <b className="text-gold">{fmtHours(plan.capacityMin)}</b> usable.
        </p>
        <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
          {plan.explanation.slice(1).map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
        {suggestions.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-border pt-3">
            <p className="text-sm font-medium text-gold-soft">To make it fit</p>
            {suggestions.map((s) => (
              <div key={s.id} className="text-sm">
                <p className="text-cream">{s.title}</p>
                <p className="text-xs text-muted-foreground">{s.detail}</p>
              </div>
            ))}
            {mode !== "recitation" && (
              <Button size="sm" variant="outline" onClick={() => { set({ settings: { ...settings, mode: mode === "tafsir" ? "tarjuma" : "recitation" } }); rebuildPlan("Switched to a lighter goal"); toast.success("Switched to a lighter goal"); }}>
                Switch to a lighter goal
              </Button>
            )}
          </div>
        )}
      </Panel>

      <SectionTitle>Khatm calendar</SectionTitle>
      <div className="grid grid-cols-6 gap-1.5" role="list" aria-label="30-day calendar">
        {plan.days.map((d) => {
          const s = stat(d);
          const today = d.dayNo === app.todayNo;
          return (
            <button key={d.dayNo} role="listitem" onClick={() => setSel(d)} className={`relative aspect-square rounded-xl border text-sm font-semibold transition active:scale-95 ${TONE[s.status]} ${today ? "ring-2 ring-cream" : ""}`} aria-label={`Day ${d.dayNo}: ${s.status}`}>
              {d.dayNo}
              {d.isBuffer && <span className="absolute bottom-0.5 left-0 right-0 text-[8px] font-normal opacity-70">buffer</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
        <span><i className="me-1 inline-block size-2.5 rounded-sm bg-gold" />done</span>
        <span><i className="me-1 inline-block size-2.5 rounded-sm bg-gold/35" />partial</span>
        <span><i className="me-1 inline-block size-2.5 rounded-sm bg-red-500/40" />missed</span>
        <span><i className="me-1 inline-block size-2.5 rounded-sm border border-border" />upcoming</span>
      </div>

      <SectionTitle>Day by day</SectionTitle>
      <ul className="space-y-2">
        {plan.days.filter((d) => d.ayahCount > 0).map((d) => {
          const s = stat(d);
          return (
            <li key={d.dayNo}>
              <button onClick={() => setSel(d)} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card/70 p-3 text-start">
                <span className={`grid size-9 shrink-0 place-items-center rounded-lg border text-sm font-semibold ${TONE[s.status]}`}>{d.dayNo}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-cream">{rangeLabel(meta, d.from, d.to)}</span>
                  <span className="block text-xs text-muted-foreground">{pagesIn(core.meta, d.from, d.to).toFixed(1)} pages · {fmtDur(d.minutes)} · {d.sessions.length} session{d.sessions.length === 1 ? "" : "s"}</span>
                </span>
                {d.overCapacity && <Pill tone="bad">over</Pill>}
              </button>
            </li>
          );
        })}
      </ul>

      <SectionTitle>History</SectionTitle>
      <Panel className="space-y-1 text-xs text-muted-foreground">
        {[...plan.history].reverse().slice(0, 6).map((h) => (
          <p key={h.version}>v{h.version} · {new Date(h.at).toLocaleDateString()} · {h.reason}</p>
        ))}
      </Panel>

      <div className="grid grid-cols-2 gap-2">
        <Link href="/routines"><Button variant="outline" className="h-11 w-full">Edit routines</Button></Link>
        <Button variant="outline" className="h-11" onClick={() => { downloadText("tilawiq-ramadan.ics", buildICS({ plan, meta, fromDay: 1, leadMin: 10 })); toast.success("Calendar file downloaded"); }}>
          <CalendarDays className="me-1 size-4" /> Export .ics
        </Button>
      </div>

      <Sheet open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl border-gold/30 bg-[#0B3B2E] px-4 pb-8 pt-5">
          {sel && (
            <>
              <SheetHeader className="p-0 text-start">
                <SheetTitle className="font-display text-2xl text-cream">Day {sel.dayNo} · {sel.date}</SheetTitle>
                <SheetDescription>{sel.ayahCount ? `${rangeLabel(meta, sel.from, sel.to)} — ${paraRukuLabel(meta, sel.from, sel.to)}` : "Buffer day — nothing scheduled."}</SheetDescription>
              </SheetHeader>
              <div className="mt-3 space-y-2">
                {sel.sessions.map((s, i) => (
                  <div key={i} className="rounded-xl border border-border bg-black/15 p-3">
                    <div className="flex items-center justify-between text-sm text-cream">
                      <span>{fmtClock(s.start)} – {fmtClock(s.end)}</span>
                      <Chip active className="!py-0.5 text-xs">{s.kind.replace("_", " ")}</Chip>
                    </div>
                    <p className="mt-1 text-sm text-cream/90">{rangeLabel(meta, s.from, s.to)}</p>
                    <Link href={`/reader?from=${s.from}&to=${s.to}`} className="text-xs text-gold underline underline-offset-2">Open in reader</Link>
                  </div>
                ))}
                {sel.ayahCount > 0 && sel.sessions.length === 0 && <p className="text-sm text-amber-200">No free window found for this day — tap “Busy day?” on Today to adjust, or lower your routine load.</p>}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
