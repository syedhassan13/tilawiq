"use client";
import { useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cityLabel, METHOD_LABEL, type DayTimes } from "@/lib/prayer";
import { timesOf, type TimesCtx } from "@/lib/timetable";
import { fmtClock } from "@/lib/describe";
import { cn } from "@/lib/utils";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (iso: string) => `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`;

/** Sehri, the five prayers and Iftar for every day of Ramadan. */
export function PrayerTable({ times, todayISO, className }: { times: DayTimes[]; todayISO?: string; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full min-w-[560px] border-collapse text-[12px] tabular-nums">
        <thead>
          <tr className="sticky top-0 bg-vellum text-start text-[10px] uppercase tracking-wide text-gold-text">
            <th className="py-2 pe-2 text-start font-semibold">Day</th>
            <th className="px-1 text-start font-semibold">Sehri ends</th>
            <th className="px-1 text-start font-semibold">Sunrise</th>
            <th className="px-1 text-start font-semibold">Dhuhr</th>
            <th className="px-1 text-start font-semibold">Asr</th>
            <th className="px-1 text-start font-semibold text-vermillion">Iftar</th>
            <th className="px-1 text-start font-semibold">Isha</th>
          </tr>
        </thead>
        <tbody>
          {times.map((t) => (
            <tr key={t.date} className={cn("border-t border-dotted border-gold", t.date === todayISO && "bg-wash-row font-semibold", t.weekday === 5 && "text-lapis")}>
              <td className="whitespace-nowrap py-1.5 pe-2">
                <span className="font-semibold">{t.dayNo}</span> <span className="text-ink-muted">{DAY_NAMES[t.weekday]} {shortDate(t.date)}</span>
              </td>
              <td className="whitespace-nowrap px-1">{fmtClock(t.sehri)}</td>
              <td className="whitespace-nowrap px-1">{fmtClock(t.sunrise)}</td>
              <td className="whitespace-nowrap px-1">{fmtClock(t.dhuhr)}</td>
              <td className="whitespace-nowrap px-1">{fmtClock(t.asr)}</td>
              <td className="whitespace-nowrap px-1 text-vermillion">{fmtClock(t.iftar)}</td>
              <td className="whitespace-nowrap px-1">{fmtClock(t.isha)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Bottom sheet with the full 30-day sheet. */
export function PrayerTimesSheet({ open, onOpenChange, ctx, todayISO }: { open: boolean; onOpenChange: (o: boolean) => void; ctx: TimesCtx; todayISO?: string }) {
  const times = useMemo(() => (open ? timesOf(ctx) : []), [open, ctx]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-h-[88dvh] max-w-[480px] overflow-y-auto border-t border-gold bg-vellum px-4 pb-8 pt-5">
        <SheetHeader className="p-0 text-start">
          <SheetTitle className="font-display text-2xl text-ink">Sehri, Iftar &amp; prayer times</SheetTitle>
          <SheetDescription className="text-ink-muted">
            {cityLabel(ctx.city)} · {METHOD_LABEL[ctx.method]} · {ctx.madhab === "Hanafi" ? "Hanafi" : "Shafi'i"} Asr. Fajr is the end of Sehri and Maghrib is Iftar. Fridays are in blue.
          </SheetDescription>
        </SheetHeader>
        <PrayerTable times={times} todayISO={todayISO} className="mt-3" />
      </SheetContent>
    </Sheet>
  );
}

/** Small icon button that opens the 30-day sheet. */
export function TimesButton({ ctx, label = "All prayer, Sehri & Iftar times", className }: { ctx: TimesCtx; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={label} title={label} className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-rule bg-vellum text-lapis hover:border-gold", className)}>
        <CalendarClock className="size-5" />
      </button>
      <PrayerTimesSheet open={open} onOpenChange={setOpen} ctx={ctx} />
    </>
  );
}
