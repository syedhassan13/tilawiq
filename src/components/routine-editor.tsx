"use client";
import { useMemo, useState } from "react";
import { Clock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BlockType, Routine, TimeBlock } from "@/lib/engine";
import { blockIntervals, hhmm } from "@/lib/engine";
import { BLOCK_META, uid } from "@/lib/routines";
import { fmtClock } from "@/lib/describe";
import { prayersOf, type TimesCtx } from "@/lib/timetable";
import { TimesButton } from "@/components/prayer-table";
import { cn } from "@/lib/utils";
import { Chip, NativeSelect, TextInput, TimeInput, WEEKDAY_SHORT, Field } from "./form";

export interface Anchor {
  key: string;
  label: string;
  minute: number;
}

/** Prayer / Sehri / Iftar times for Day 1, worked out from the person's city. Used as one-tap suggestions and timeline ticks. */
export function useAnchors(times?: TimesCtx): Anchor[] {
  return useMemo(() => {
    if (!times) return [];
    const p = prayersOf(times)(times.startDate);
    return [
      { key: "sehri", label: "Sehri", minute: p.fajr - 40 },
      { key: "fajr", label: "Fajr", minute: p.fajr },
      { key: "sunrise", label: "Sunrise", minute: p.sunrise },
      { key: "dhuhr", label: "Dhuhr", minute: p.dhuhr },
      { key: "asr", label: "Asr", minute: p.asr },
      { key: "iftar", label: "Iftar", minute: p.maghrib },
      { key: "isha", label: "Isha", minute: p.isha },
    ];
  }, [times]);
}

/** 24-hour strip showing the routine's busy blocks and (when known) the prayer times as gold ticks. */
export function Timeline({ blocks, className, anchors = [] }: { blocks: TimeBlock[]; className?: string; anchors?: Anchor[] }) {
  return (
    <div className={className}>
      <div className="relative h-6 overflow-hidden rounded-md border border-rule bg-track" role="img" aria-label="24-hour timeline of this routine">
        {blocks.flatMap((b) =>
          blockIntervals(b).map((iv, i) => (
            <div key={`${b.id}-${i}`} className="absolute inset-y-0 opacity-90" title={`${b.label || BLOCK_META[b.type].label} ${hhmm(b.start)}–${hhmm(b.end)}`} style={{ left: `${(iv.s / 1440) * 100}%`, width: `${((iv.e - iv.s) / 1440) * 100}%`, background: BLOCK_META[b.type].color }} />
          )),
        )}
        {anchors.map((a) => (
          <div key={a.key} className="absolute inset-y-0 w-0.5 bg-gold" title={`${a.label} ${fmtClock(a.minute)}`} style={{ left: `${(a.minute / 1440) * 100}%` }} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-ink-muted">
        {["00", "06", "12", "18", "24"].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      {anchors.length > 0 && <p className="mt-0.5 text-[10px] text-ink-muted">Gold lines are prayer, Sehri and Iftar times for your city (Day 1).</p>}
    </div>
  );
}

const TYPES = (Object.keys(BLOCK_META) as BlockType[]).map((t) => ({ value: t, label: BLOCK_META[t].label }));
const ADD_TYPES: BlockType[] = ["sleep", "work", "uni", "meal", "busy", "custom"];
const DEFAULT_TIME: Record<BlockType, [number, number]> = { sleep: [23 * 60 + 30, 4 * 60 + 30], work: [9 * 60, 17 * 60], uni: [9 * 60, 13 * 60], commute: [8 * 60, 9 * 60], meal: [13 * 60, 14 * 60], family: [19 * 60, 21 * 60], business: [10 * 60, 17 * 60], busy: [11 * 60, 12 * 60], custom: [11 * 60, 12 * 60] };

function TimeField({ label, value, onChange, anchors, open, onToggle }: { label: string; value: number; onChange: (m: number) => void; anchors: Anchor[]; open: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <TimeInput ariaLabel={label} className="h-10" value={value} onChange={onChange} />
      {anchors.length > 0 && (
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`Use a prayer time for ${label.toLowerCase()}`} title="Use a prayer time" className={cn("inline-flex size-10 items-center justify-center rounded-md border", open ? "border-lapis bg-lapis text-on-lapis" : "border-rule text-lapis")}>
          <Clock className="size-4" />
        </button>
      )}
    </div>
  );
}

export function RoutineEditor({ routine, onChange, onDelete, times }: { routine: Routine; onChange: (r: Routine) => void; onDelete?: () => void; times?: TimesCtx }) {
  const upd = (patch: Partial<Routine>) => onChange({ ...routine, ...patch });
  const setBlock = (id: string, patch: Partial<TimeBlock>) => upd({ blocks: routine.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  const anchors = useAnchors(times);
  const [suggest, setSuggest] = useState<{ id: string; field: "start" | "end" } | null>(null);
  const addBlock = (type: BlockType) => {
    const [start, end] = DEFAULT_TIME[type];
    upd({ blocks: [...routine.blocks, { id: uid("b"), type, start, end }] });
  };
  return (
    <div className="space-y-4">
      <Field label="Routine name">
        <TextInput value={routine.name} onChange={(e) => upd({ name: e.target.value })} maxLength={40} />
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">Applies on</p>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAY_SHORT.map((d, i) => (
            <Chip key={d} active={routine.days.includes(i)} onClick={() => upd({ days: routine.days.includes(i) ? routine.days.filter((x) => x !== i) : [...routine.days, i].sort() })}>
              {d}
            </Chip>
          ))}
        </div>
      </div>

      {times && anchors.length > 0 && (
        <div className="rounded-lg border border-rule bg-parchment p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">Your prayer times <span className="font-normal text-ink-muted">(Day 1, from your city)</span></p>
            <TimesButton ctx={times} />
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums">
            {anchors.map((a) => (
              <span key={a.key} className={a.key === "iftar" ? "text-vermillion" : "text-ink"}>
                <span className="text-ink-muted">{a.label}</span> {fmtClock(a.minute)}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-ink-muted">Prayers, Sehri and Iftar are kept free automatically. You don&apos;t need to add them. Tap the clock icon beside a time to use one of these. The grid icon shows all 30 days.</p>
        </div>
      )}

      <Timeline blocks={routine.blocks} anchors={anchors} />

      <div className="space-y-2">
        {routine.blocks.map((b) => {
          const sOpen = suggest?.id === b.id && suggest.field === "start";
          const eOpen = suggest?.id === b.id && suggest.field === "end";
          return (
            <div key={b.id} className="space-y-2 rounded-lg border border-border bg-vellum p-2.5">
              <div className="flex items-center gap-2">
                <span className="size-3 shrink-0 rotate-45" style={{ background: BLOCK_META[b.type].color }} />
                <NativeSelect ariaLabel="Block type" className="h-10 flex-1" value={b.type} onChange={(v) => setBlock(b.id, { type: v as BlockType })} options={TYPES} />
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove block" onClick={() => upd({ blocks: routine.blocks.filter((x) => x.id !== b.id) })}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <TextInput aria-label={b.type === "custom" ? "What is it?" : "Name (optional)"} className="h-10" value={b.label ?? ""} maxLength={40} placeholder={b.type === "custom" ? "What is it? Type anything…" : `Name (optional) · ${BLOCK_META[b.type].hint}`} onChange={(e) => setBlock(b.id, { label: e.target.value })} />
              <div className="flex flex-wrap items-center gap-2">
                <TimeField label="Start" value={b.start} onChange={(m) => setBlock(b.id, { start: m })} anchors={anchors} open={sOpen} onToggle={() => setSuggest(sOpen ? null : { id: b.id, field: "start" })} />
                <span className="text-ink-muted">→</span>
                <TimeField label="End" value={b.end} onChange={(m) => setBlock(b.id, { end: m })} anchors={anchors} open={eOpen} onToggle={() => setSuggest(eOpen ? null : { id: b.id, field: "end" })} />
              </div>
              {(sOpen || eOpen) && (
                <div className="flex flex-wrap gap-1.5 border-t border-dotted border-gold pt-2" role="group" aria-label={`Set the ${sOpen ? "start" : "end"} to`}>
                  {anchors.map((a) => (
                    <button key={a.key} type="button" onClick={() => { setBlock(b.id, sOpen ? { start: a.minute } : { end: a.minute }); setSuggest(null); }} className="min-h-9 rounded-md border border-gold px-2.5 text-xs text-ink hover:bg-gold-wash">
                      {a.label} <span className="tabular-nums text-ink-muted">{fmtClock(a.minute)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <p className="text-xs text-ink-muted">An end time earlier than the start (e.g. sleep 23:30 → 04:30) means it runs past midnight.</p>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium text-ink">Add to this routine</p>
        <div className="flex flex-wrap gap-1.5">
          {ADD_TYPES.map((t) => (
            <Chip key={t} onClick={() => addBlock(t)}>
              <Plus className="me-0.5 inline size-3" />
              {BLOCK_META[t].label}
            </Chip>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-muted">Choose <b>Custom</b> to write your own, like “Gym”, “Tuition” or “Visiting nani”.</p>
      </div>

      {onDelete && (
        <Button type="button" variant="ghost" size="sm" className="text-vermillion" onClick={onDelete}>
          <Trash2 className="me-1 size-4" /> Delete routine
        </Button>
      )}
    </div>
  );
}
