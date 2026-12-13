"use client";
import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, NativeSelect, TimeInput } from "@/components/form";
import { anchorBusy, resolveReadingPref, weekdayOf, type AnchorName, type DayInput, type Prefs, type ReadingPref } from "@/lib/engine";
import { prayersOf, type TimesCtx } from "@/lib/timetable";
import { fmtClock } from "@/lib/describe";
import { uid } from "@/lib/routines";

export const ANCHOR_LABEL: Record<AnchorName, string> = {
  sehri: "Sehri (start of the meal)",
  fajr: "Fajr",
  sunrise: "Sunrise",
  dhuhr: "Dhuhr",
  asr: "Asr",
  maghrib: "Iftar (Maghrib)",
  isha: "Isha",
  taraweeh: "End of Taraweeh",
};
const ANCHORS = Object.keys(ANCHOR_LABEL) as AnchorName[];
const DURATIONS = [10, 15, 20, 30, 45, 60].map((m) => ({ value: String(m), label: `${m} min` }));

const QUICK: { label: string; pref: Omit<ReadingPref, "id"> }[] = [
  { label: "After Fajr", pref: { when: "after", anchor: "fajr", at: 15, minutes: 30 } },
  { label: "Before Fajr", pref: { when: "before", anchor: "sehri", at: 0, minutes: 30 } },
  { label: "After Dhuhr", pref: { when: "after", anchor: "dhuhr", at: 15, minutes: 20 } },
  { label: "After Asr", pref: { when: "after", anchor: "asr", at: 15, minutes: 30 } },
  { label: "Before Iftar", pref: { when: "before", anchor: "maghrib", at: 10, minutes: 30 } },
  { label: "After Taraweeh", pref: { when: "after", anchor: "taraweeh", at: 5, minutes: 30 } },
];

function describe(r: ReadingPref): string {
  if (r.when === "exact") return `${r.minutes} min from ${fmtClock(r.at)}`;
  const a = ANCHOR_LABEL[r.anchor ?? "fajr"].replace(/ \(.*\)/, "");
  const off = r.at ? `${r.at} min ` : "";
  return r.when === "after" ? `${r.minutes} min, starting ${off}after ${a}` : `${r.minutes} min, ending ${off}before ${a}`;
}

/** "Which times work best for you?" Chosen slots are filled with Quran first by the planner. */
export function ReadingTimesEditor({ value, onChange, prefs, times }: { value: ReadingPref[]; onChange: (v: ReadingPref[]) => void; prefs: Prefs; times: TimesCtx }) {
  const day1 = useMemo<DayInput>(() => ({ date: times.startDate, dayNo: 1, weekday: weekdayOf(times.startDate), prayers: prayersOf(times)(times.startDate), blocks: [] }), [times]);
  const busy = useMemo(() => anchorBusy(day1, prefs), [day1, prefs]);
  const set = (id: string, patch: Partial<ReadingPref>) => onChange(value.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const preview = (r: ReadingPref) => {
    const iv = resolveReadingPref(day1, prefs, r);
    const lost = busy.reduce((s, b) => s + Math.max(0, Math.min(iv.e, b.e) - Math.max(iv.s, b.s)), 0);
    return { iv, lost: Math.min(lost, iv.e - iv.s) };
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">Tell us when you like to read. Tilawiq puts your sittings in these times first, and only uses other free gaps if it has to.</p>
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((q) => (
          <Chip key={q.label} onClick={() => onChange([...value, { id: uid("rp"), ...q.pref }])}>
            <Plus className="me-0.5 inline size-3" />
            {q.label}
          </Chip>
        ))}
        <Chip onClick={() => onChange([...value, { id: uid("rp"), when: "exact", at: 21 * 60, minutes: 30 }])}>
          <Plus className="me-0.5 inline size-3" />
          Exact time
        </Chip>
      </div>
      {value.length === 0 && <p className="text-xs text-ink-muted">Nothing chosen yet. Tilawiq will pick the best gaps by itself (after Fajr, before Iftar, after Taraweeh).</p>}
      <ul className="space-y-2">
        {value.map((r) => {
          const { iv, lost } = preview(r);
          return (
            <li key={r.id} className="space-y-2 rounded-lg border border-rule bg-vellum p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[15px] font-semibold text-ink">{describe(r)}</p>
                  <p className="text-xs text-ink-muted">Day 1: {fmtClock(iv.s)} – {fmtClock(iv.e)}</p>
                  {lost > 0 && <p className="text-xs text-vermillion">{lost} min of this overlaps a prayer, Sehri or Iftar, so only the rest is used.</p>}
                </div>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove this reading time" onClick={() => onChange(value.filter((x) => x.id !== r.id))}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <NativeSelect ariaLabel="Kind of time" className="h-10 w-32" value={r.when} onChange={(v) => set(r.id, { when: v as ReadingPref["when"], anchor: r.anchor ?? "fajr", at: v === "exact" ? 21 * 60 : r.when === "exact" ? 15 : r.at })} options={[{ value: "after", label: "After" }, { value: "before", label: "Before" }, { value: "exact", label: "Exact time" }]} />
                {r.when === "exact" ? (
                  <TimeInput ariaLabel="Start time" className="h-10" value={r.at} onChange={(m) => set(r.id, { at: m })} />
                ) : (
                  <>
                    <NativeSelect ariaLabel="Anchor" className="h-10 w-48" value={r.anchor ?? "fajr"} onChange={(v) => set(r.id, { anchor: v as AnchorName })} options={ANCHORS.map((a) => ({ value: a, label: ANCHOR_LABEL[a] }))} />
                    <label className="flex items-center gap-1.5 text-sm text-ink-muted">
                      gap
                      <input type="number" min={0} max={240} step={5} inputMode="numeric" aria-label="Minutes away from the anchor" value={r.at} onChange={(e) => set(r.id, { at: Math.max(0, Math.min(240, Number(e.target.value) || 0)) })} className="h-10 w-16 rounded-md border border-ink-muted bg-vellum px-2 text-base text-ink" />
                      min
                    </label>
                  </>
                )}
                <NativeSelect ariaLabel="How long" className="h-10 w-28" value={String(r.minutes)} onChange={(v) => set(r.id, { minutes: Number(v) })} options={DURATIONS} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
