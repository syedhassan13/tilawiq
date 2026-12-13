"use client";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { Chip } from "@/components/form";
import { Star } from "@/components/ornaments";
import { fmtClock, fmtDur } from "@/lib/describe";
import { WEEKDAY_LONG, type TDay, type TItem } from "@/lib/timetable";
import { cn } from "@/lib/utils";

const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const range = (i: TItem) => `${fmtClock(i.start)} – ${fmtClock(i.end)}`;

/** The whole day on a 24-hour strip: routine, prayers (ticks) and Quran slots (gold). */
function DayStrip24({ items }: { items: TItem[] }) {
  return (
    <div dir="ltr">
      <div className="relative h-7 overflow-hidden rounded-md border border-rule bg-track" role="img" aria-label="Your day on a 24-hour strip">
        {items.filter((i) => i.kind !== "free" && i.kind !== "prayer" && i.kind !== "quran").map((i, k) => (
          <div key={k} className="absolute inset-y-0 opacity-80" style={{ left: `${(i.start / 1440) * 100}%`, width: `${((i.end - i.start) / 1440) * 100}%`, background: i.color }} title={`${i.label} ${range(i)}`} />
        ))}
        {items.filter((i) => i.kind === "prayer").map((i, k) => (
          <div key={`p${k}`} className="absolute inset-y-0 bg-ink" style={{ left: `${(i.start / 1440) * 100}%`, width: 2 }} title={`${i.label} ${fmtClock(i.start)}`} />
        ))}
        {items.filter((i) => i.kind === "quran").map((i, k) => (
          <div key={`q${k}`} className="absolute inset-y-1 min-w-[3px] rounded-[1px] bg-gold" style={{ left: `${(i.start / 1440) * 100}%`, width: `${((i.end - i.start) / 1440) * 100}%` }} title={`Quran ${range(i)}`} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-ink-muted">
        {["00", "06", "12", "18", "24"].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </div>
  );
}

function Row({ i, onEdit }: { i: TItem; onEdit?: (blockId?: string) => void }) {
  const quran = i.kind === "quran";
  const free = i.kind === "free";
  return (
    <li className={cn("flex items-stretch gap-3 py-2", quran && "-mx-2 bg-gold-wash px-2", free && "opacity-80")}>
      <span aria-hidden="true" className={cn("w-1 shrink-0 rounded-[1px]", free && "border border-dashed border-gold-text bg-transparent")} style={free ? undefined : { background: quran ? "var(--gold)" : i.color }} />
      <div className="w-[116px] shrink-0 text-[13px] tabular-nums text-ink-muted">{range(i)}</div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("flex items-center gap-1.5 text-[15px] leading-tight", quran ? "font-semibold text-ink" : free ? "text-gold-text" : "text-ink")}>
          {quran && <Star size={14} fill="var(--gold)" stroke="var(--gold)" strokeWidth={0} />}
          {i.label}
        </span>
        <span className="text-xs text-ink-muted">
          {fmtDur(i.end - i.start)}
          {quran && i.chosen ? " · in a time you chose" : ""}
          {i.note && i.kind !== "quran" ? ` · ${i.note}` : quran && i.note ? ` · ${i.note}` : ""}
        </span>
      </div>
      {i.blockId && onEdit && (
        <button type="button" onClick={() => onEdit(i.blockId)} aria-label={`Edit ${i.label}`} className="inline-flex size-10 shrink-0 items-center justify-center text-lapis">
          <Pencil className="size-4" />
        </button>
      )}
    </li>
  );
}

/** Monday to Sunday: tabs for the day, a 24-hour strip, and every item in time order. Gaps are offered as extra Quran time. */
export function WeekTimetable({ days, onEdit, initialWeekday }: { days: TDay[]; onEdit?: (blockId?: string) => void; initialWeekday?: number }) {
  const [wd, setWd] = useState(initialWeekday ?? days[0]?.weekday ?? 1);
  const day = days.find((d) => d.weekday === wd) ?? days[0];
  if (!day) return null;
  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Day of the week" className="grid grid-cols-7 gap-1">
        {days.map((d) => (
          <Chip key={d.weekday} active={d.weekday === wd} onClick={() => setWd(d.weekday)} className="!min-h-10 !px-0 text-center text-[13px]">
            {SHORT[d.weekday]}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-display text-xl text-ink">{WEEKDAY_LONG[day.weekday]}</h3>
        <p className="text-xs text-ink-muted">
          {day.routineName ? `Routine: ${day.routineName}` : "No routine: a free day"} · Quran about {fmtDur(day.quranMin)}
        </p>
      </div>
      <DayStrip24 items={day.items} />
      <ul className="divide-y divide-dotted divide-gold">
        {day.items.map((i, k) => (
          <Row key={`${i.kind}-${i.start}-${k}`} i={i} onEdit={onEdit} />
        ))}
      </ul>
      <p className="text-[11px] leading-relaxed text-ink-muted">
        Gold rows are your planned Quran sittings. Dashed rows are free gaps you could use for extra reading. Times follow Day {day.dayNo} of Ramadan and move by about a minute a day.
      </p>
    </div>
  );
}
