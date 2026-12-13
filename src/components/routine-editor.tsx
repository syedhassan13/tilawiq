"use client";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BlockType, Routine, TimeBlock } from "@/lib/engine";
import { blockIntervals, hhmm } from "@/lib/engine";
import { BLOCK_META, uid } from "@/lib/routines";
import { Chip, NativeSelect, TextInput, TimeInput, WEEKDAY_SHORT, Field } from "./form";

/** 24-hour strip showing the routine's busy blocks. */
export function Timeline({ blocks, className }: { blocks: TimeBlock[]; className?: string }) {
  return (
    <div className={className}>
      <div className="relative h-6 overflow-hidden rounded-lg bg-black/30" role="img" aria-label="24-hour timeline of this routine">
        {blocks.flatMap((b) =>
          blockIntervals(b).map((iv, i) => (
            <div key={`${b.id}-${i}`} className="absolute inset-y-0 opacity-90" title={`${BLOCK_META[b.type].label} ${hhmm(b.start)}–${hhmm(b.end)}`} style={{ left: `${(iv.s / 1440) * 100}%`, width: `${((iv.e - iv.s) / 1440) * 100}%`, background: BLOCK_META[b.type].color }} />
          )),
        )}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-muted-foreground">
        {["00", "06", "12", "18", "24"].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </div>
  );
}

const TYPES = (Object.keys(BLOCK_META) as BlockType[]).map((t) => ({ value: t, label: BLOCK_META[t].label }));

export function RoutineEditor({ routine, onChange, onDelete }: { routine: Routine; onChange: (r: Routine) => void; onDelete?: () => void }) {
  const upd = (patch: Partial<Routine>) => onChange({ ...routine, ...patch });
  const setBlock = (id: string, patch: Partial<TimeBlock>) => upd({ blocks: routine.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  return (
    <div className="space-y-4">
      <Field label="Routine name">
        <TextInput value={routine.name} onChange={(e) => upd({ name: e.target.value })} maxLength={40} />
      </Field>
      <div>
        <p className="mb-1.5 text-sm font-medium text-cream">Applies on</p>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAY_SHORT.map((d, i) => (
            <Chip key={d} active={routine.days.includes(i)} onClick={() => upd({ days: routine.days.includes(i) ? routine.days.filter((x) => x !== i) : [...routine.days, i].sort() })}>
              {d}
            </Chip>
          ))}
        </div>
      </div>
      <Timeline blocks={routine.blocks} />
      <div className="space-y-2">
        {routine.blocks.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-black/15 p-2">
            <span className="size-3 shrink-0 rounded-full" style={{ background: BLOCK_META[b.type].color }} />
            <NativeSelect ariaLabel="Block type" className="h-10 w-28" value={b.type} onChange={(v) => setBlock(b.id, { type: v as BlockType })} options={TYPES} />
            <TimeInput ariaLabel="Start" className="h-10" value={b.start} onChange={(m) => setBlock(b.id, { start: m })} />
            <span className="text-muted-foreground">→</span>
            <TimeInput ariaLabel="End" className="h-10" value={b.end} onChange={(m) => setBlock(b.id, { end: m })} />
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove block" onClick={() => upd({ blocks: routine.blocks.filter((x) => x.id !== b.id) })}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">An end time earlier than the start (e.g. sleep 23:30 → 04:30) means it runs past midnight.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => upd({ blocks: [...routine.blocks, { id: uid("b"), type: "custom", start: 600, end: 660 }] })}>
          <Plus className="me-1 size-4" /> Add block
        </Button>
        {onDelete && (
          <Button type="button" variant="ghost" size="sm" className="text-red-300" onClick={onDelete}>
            <Trash2 className="me-1 size-4" /> Delete routine
          </Button>
        )}
      </div>
    </div>
  );
}
