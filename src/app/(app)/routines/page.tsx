"use client";
import { assignWeekdays } from "@/lib/engine/calendar";
import { useMemo, useState } from "react";
import { Download, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AiRoutineImport, toReadingPrefs } from "@/components/ai-routine-import";
import { RoutineEditor, Timeline } from "@/components/routine-editor";
import { Chip } from "@/components/form";
import { Panel, Tag, SectionTitle } from "@/components/ui-kit";
import { ReadingTimesEditor } from "@/components/reading-times";
import { WeekTimetable } from "@/components/week-timetable";
import { TimesButton } from "@/components/prayer-table";
import { useTimesCtx } from "@/lib/use-times";
import { weekTimetable } from "@/lib/timetable";
import { downloadPlanPdf } from "@/lib/pdf";
import { buildICS, downloadText } from "@/lib/ics";
import { buildWindows, dayInputs, weekdayOf, type Routine } from "@/lib/engine";
import { ROUTINE_TEMPLATES } from "@/lib/routines";
import { prayersFn } from "@/lib/planning";
import { rebuildPlan } from "@/lib/actions";
import { useStore } from "@/lib/store";
import { fmtClock } from "@/lib/describe";
import { useApp } from "@/lib/use-app";

export default function RoutinesPage() {
  const routines = useStore((s) => s.routines);
  const settings = useStore((s) => s.settings);
  const profile = useStore((s) => s.profile);
  const set = useStore((s) => s.set);
  const dateAssignments = useStore((s) => s.dateAssignments);
  const app = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const times = useTimesCtx();

  const update = (rs: Routine[]) => { set({ routines: rs }); setDirty(true); };

  const week = useMemo(() => weekTimetable({ routines, dateAssignments: dateAssignments, prefs: settings.prefs, plan: app.plan, times }), [routines, dateAssignments, settings.prefs, app.plan, times]);
  const editBlock = (blockId?: string) => {
    const r = routines.find((x) => x.blocks.some((b) => b.id === blockId));
    if (r) {
      setOpen(r.id);
      document.getElementById(`routine-${r.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  async function pdf() {
    if (!app.plan || !app.core) return;
    setPdfBusy(true);
    try {
      await downloadPlanPdf({ name: profile.name || undefined, times, prefs: settings.prefs, routines, dateAssignments: dateAssignments, plan: app.plan, meta: app.core.meta });
      toast.success("PDF saved to your downloads");
    } catch {
      toast.error("Could not make the PDF. Try again.");
    } finally {
      setPdfBusy(false);
    }
  }

  // Free windows on the first day each routine applies - shows the time model at work
  const preview = useMemo(() => {
    const out: Record<string, { s: number; e: number; kind: string; q: number }[]> = {};
    const pf = prayersFn(profile);
    for (const r of routines) {
      const d = dayInputs({ startDate: settings.startDate, prayersFor: pf, routines: [{ ...r, days: [0, 1, 2, 3, 4, 5, 6] }] }).find((x) => r.days.includes(weekdayOf(x.date)));
      out[r.id] = d ? buildWindows(d, settings.prefs).map((w) => ({ s: w.start, e: w.end, kind: w.kind, q: w.quality })) : [];
    }
    return out;
  }, [routines, settings, profile]);

  return (
    <div className="tq-stagger space-y-4 pb-4">
      <header>
        <h1 className="font-display text-[27px] leading-[1.1] text-ink">Routines</h1>
        <p className="text-sm text-ink-muted">Create as many as you need and reuse them. Assigning a weekday moves it from the previous routine. Date overrides take priority.</p>
      </header>

      {dirty && (
        <Button className=" h-12 w-full font-semibold" onClick={() => { rebuildPlan("Routines changed"); setDirty(false); toast.success("Plan rebuilt around your new routines"); }}>
          <RefreshCw className="me-1 size-4" /> Update my plan from today
        </Button>
      )}

      <div className="space-y-3">
        {routines.map((r) => (
          <Panel key={r.id} id={`routine-${r.id}`} className="scroll-mt-4">
            <button type="button" className="flex w-full items-center justify-between text-start" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
              <span>
                <span className="font-display text-xl text-ink">{r.name}</span>
                <span className="mt-0.5 block text-xs text-ink-muted">{r.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" · ")}</span>
              </span>
              <span className="text-xs text-gold-text">{open === r.id ? "Close" : "Edit"}</span>
            </button>
            {open === r.id ? (
              <div className="mt-3">
                <RoutineEditor routine={r} times={times} onChange={(nr) => update(assignWeekdays(routines, [nr]))} onDelete={() => { update(routines.filter((x) => x.id !== r.id)); setOpen(null); }} />
              </div>
            ) : (
              <Timeline blocks={r.blocks} className="mt-2" />
            )}
            <div className="mt-3 border-t border-border pt-2">
              <p className="mb-1 text-xs uppercase tracking-wide text-gold-text">Free reading windows</p>
              <div className="flex flex-wrap gap-1.5">
                {preview[r.id]?.length ? preview[r.id].map((w, i) => (
                  <Tag key={i} tone={w.q >= 0.8 ? "gold" : "default"}>{fmtClock(w.s)}–{fmtClock(w.e)} · {w.kind.replace("_", " ")}</Tag>
                )) : <span className="text-xs text-ink-muted">No free window — everything is busy.</span>}
              </div>
            </div>
          </Panel>
        ))}
        {routines.length === 0 && <Panel className="text-center text-sm text-ink-muted">No routines yet — add one below.</Panel>}
      </div>

      <SectionTitle>Add a routine</SectionTitle>
      <div className="flex flex-wrap gap-1.5">
        {ROUTINE_TEMPLATES.map((t) => (
          <Chip key={t.id} onClick={() => { update(assignWeekdays(routines, [t.build()])); toast.success(`${t.name} added`); }}><Plus className="me-0.5 inline size-3" />{t.name}</Chip>
        ))}
      </div>
      <Panel>
        <p className="mb-2 font-display text-lg text-ink">…or describe it</p>
        <AiRoutineImport
          ctx={times}
          onAdd={(r, prefs) => {
            update(assignWeekdays(routines, r));
            const rp = toReadingPrefs(prefs);
            if (rp.length || prefs?.taraweeh) {
              set({ settings: { ...settings, prefs: { ...settings.prefs, readingPrefs: [...(settings.prefs.readingPrefs ?? []), ...rp].slice(0, 6), taraweeh: prefs?.taraweeh ?? settings.prefs.taraweeh } } });
              setDirty(true);
            }
          }}
        />
      </Panel>
      <SectionTitle action={<TimesButton ctx={times} />}>Best time for you to read</SectionTitle>
      <Panel>
        <ReadingTimesEditor value={settings.prefs.readingPrefs ?? []} onChange={(v) => { set({ settings: { ...settings, prefs: { ...settings.prefs, readingPrefs: v } } }); setDirty(true); }} prefs={settings.prefs} times={times} />
      </Panel>

      <SectionTitle>My weekly timetable</SectionTitle>
      <Panel>
        {dirty && <p className="mb-2 text-xs text-vermillion">You changed something. Tap “Update my plan from today” above to refresh the Quran times below.</p>}
        <WeekTimetable days={week} onEdit={editBlock} initialWeekday={new Date().getDay()} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-11" onClick={pdf} disabled={pdfBusy || !app.plan}>
            <Download className="me-1 size-4" /> {pdfBusy ? "Making PDF…" : "Download PDF"}
          </Button>
          <Button variant="outline" className="h-11" disabled={!app.plan || !app.core} onClick={() => app.plan && app.core && (downloadText("tilawiq-ramadan.ics", buildICS({ plan: app.plan, meta: app.core.meta, fromDay: 1, leadMin: 10 })), toast.success("Calendar file saved"))}>
            Add to calendar
          </Button>
        </div>
      </Panel>
      <p className="px-1 text-center text-xs text-ink-muted">Day {app.dayIdx}: changes only affect today and later days. Past days stay as they were.</p>
    </div>
  );
}
