"use client";
import { useMemo, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AiRoutineImport } from "@/components/ai-routine-import";
import { RoutineEditor, Timeline } from "@/components/routine-editor";
import { Chip } from "@/components/form";
import { Panel, Tag, SectionTitle } from "@/components/ui-kit";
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
  const app = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const update = (rs: Routine[]) => { set({ routines: rs }); setDirty(true); };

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
    <div className="rise space-y-4 pb-4">
      <header>
        <h1 className="font-display text-[27px] leading-[1.1] text-ink">Routines</h1>
        <p className="text-sm text-ink-muted">Create as many as you need and reuse them. Each weekday uses the first routine that lists it.</p>
      </header>

      {dirty && (
        <Button className=" h-12 w-full font-semibold" onClick={() => { rebuildPlan("Routines changed"); setDirty(false); toast.success("Plan rebuilt around your new routines"); }}>
          <RefreshCw className="me-1 size-4" /> Update my plan from today
        </Button>
      )}

      <div className="space-y-3">
        {routines.map((r) => (
          <Panel key={r.id}>
            <button type="button" className="flex w-full items-center justify-between text-start" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
              <span>
                <span className="font-display text-xl text-ink">{r.name}</span>
                <span className="mt-0.5 block text-xs text-ink-muted">{r.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" · ")}</span>
              </span>
              <span className="text-xs text-gold-text">{open === r.id ? "Close" : "Edit"}</span>
            </button>
            {open === r.id ? (
              <div className="mt-3">
                <RoutineEditor routine={r} onChange={(nr) => update(routines.map((x) => (x.id === r.id ? nr : x)))} onDelete={() => { update(routines.filter((x) => x.id !== r.id)); setOpen(null); }} />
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
          <Chip key={t.id} onClick={() => { update([...routines, t.build()]); toast.success(`${t.name} added`); }}><Plus className="me-0.5 inline size-3" />{t.name}</Chip>
        ))}
      </div>
      <Panel>
        <p className="mb-2 font-display text-lg text-ink">…or describe it</p>
        <AiRoutineImport onAdd={(r) => update([...routines, ...r])} />
      </Panel>
      <p className="px-1 text-center text-xs text-ink-muted">Day {app.dayIdx}: changes only affect today and later days. Past days stay as they were.</p>
    </div>
  );
}
