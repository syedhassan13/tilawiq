"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Eyebrow, Panel } from "@/components/ui-kit";
import { SunArc } from "@/components/sun-arc";
import { AsrShadow } from "@/components/asr-shadow";
import { PrayerTable } from "@/components/prayer-table";
import { useMotion } from "@/components/motion";
import { useApp } from "@/lib/use-app";
import { useStore, nowMinutes } from "@/lib/store";
import { useTimesCtx } from "@/lib/use-times";
import { addDays, diffDays, weekdayOf } from "@/lib/engine";
import { cityLabel, METHOD_LABEL, prayerMinutes, type MadhabId } from "@/lib/prayer";
import { rebuildPlan } from "@/lib/actions";
import { fmtClock } from "@/lib/describe";
import { timesOf } from "@/lib/timetable";
import { cn } from "@/lib/utils";

const ROWS = [
  { key: "fajr", en: "Fajr", ar: "الفجر", note: "Dawn · Sehri ends" },
  { key: "sunrise", en: "Sunrise", ar: "الشروق", note: "Not a prayer time" },
  { key: "dhuhr", en: "Dhuhr", ar: "الظهر", note: "Midday" },
  { key: "asr", en: "Asr", ar: "العصر", note: "Afternoon" },
  { key: "maghrib", en: "Maghrib", ar: "المغرب", note: "Sunset · Iftar" },
  { key: "isha", en: "Isha", ar: "العشاء", note: "Night" },
] as const;
type Key = (typeof ROWS)[number]["key"];

const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (iso: string) => `${DAY_LONG[weekdayOf(iso)]}, ${+iso.slice(8, 10)} ${MONTH[+iso.slice(5, 7) - 1]}`;
const untilText = (min: number) => {
  const m = Math.max(0, Math.ceil(min));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};

export default function NamazPage() {
  const app = useApp();
  const mo = useMotion();
  const times = useTimesCtx();
  const profile = useStore((s) => s.profile);
  const set = useStore((s) => s.set);
  const [offset, setOffset] = useState(0); // days away from the app's "today" being viewed
  const [now, setNow] = useState(() => nowMinutes());
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(nowMinutes()), 20_000);
    return () => clearInterval(id);
  }, []);

  const date = addDays(app.todayISO, offset);
  const isToday = offset === 0;
  const ramadanDay = diffDays(times.startDate, date) + 1;
  const inRamadan = ramadanDay >= 1 && ramadanDay <= 30;
  const opts = useMemo(() => ({ method: times.method, madhab: times.madhab, adjust: times.adjust }), [times]);
  const p = useMemo(() => prayerMinutes(date, times.city, opts), [date, times.city, opts]);
  const tomorrowFajr = useMemo(() => prayerMinutes(addDays(date, 1), times.city, opts).fajr, [date, times.city, opts]);
  const other: MadhabId = times.madhab === "Hanafi" ? "Shafi" : "Hanafi";
  const asrOther = useMemo(() => prayerMinutes(date, times.city, { ...opts, madhab: other }).asr, [date, times.city, opts, other]);
  const table = useMemo(() => timesOf(times), [times]);

  // the next prayer (Sunrise is shown but is not a prayer)
  const order: { key: Key; m: number }[] = [
    { key: "fajr", m: p.fajr },
    { key: "dhuhr", m: p.dhuhr },
    { key: "asr", m: p.asr },
    { key: "maghrib", m: p.maghrib },
    { key: "isha", m: p.isha },
  ];
  const next = isToday ? order.find((o) => o.m > now) : undefined;
  const nextKey: Key = next?.key ?? "fajr";
  const nextMin = next ? next.m - now : 1440 - now + tomorrowFajr;
  const nextRow = ROWS.find((r) => r.key === nextKey)!;

  const pickMadhab = (m: MadhabId) => {
    if (m === profile.madhab) return;
    set({ profile: { ...profile, madhab: m } });
    setChanged(true);
  };
  const friday = weekdayOf(date) === 5;

  return (
    <div className="flex flex-col gap-[18px] pb-4">
      <header {...mo("fade", 0, "flex items-start justify-between gap-3")}>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[27px] leading-[1.1] text-ink">Namaz</h1>
          <p className="text-[13px] text-ink-muted">{cityLabel(times.city)}</p>
        </div>
        <Link href="/settings" className="text-xs font-semibold !no-underline">Change city</Link>
      </header>

      {/* hero: next prayer + the sun's path */}
      <section {...mo("rise", 0.1, "relative rounded-lg bg-lapis px-[18px] pb-4 pt-5 text-on-lapis", { animationDuration: ".9s" })} aria-label="Next prayer">
        <div aria-hidden="true" className="pointer-events-none absolute inset-1.5 rounded-sm border border-gold-line" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <div className="eyebrow text-on-lapis-muted">{isToday ? "Next prayer" : longDate(date)}</div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-display text-[34px] font-semibold leading-none">{isToday ? nextRow.en : "Prayer times"}</span>
              {isToday && <span lang="ar" dir="rtl" className="amiri text-[26px] text-gold-bright">{nextRow.ar}</span>}
            </div>
            {isToday && (
              <p className="mt-1.5 text-[15px] text-on-lapis">
                <span className="tabular-nums">{fmtClock(next ? next.m : tomorrowFajr)}</span>
                <span className="text-on-lapis-muted"> · in </span>
                <span className="tabular-nums font-semibold text-gold-bright">{untilText(nextMin)}</span>
              </p>
            )}
          </div>
          {inRamadan && (
            <div className="shrink-0 text-end">
              <div className="eyebrow text-on-lapis-muted">Ramadan</div>
              <div className="font-display text-[28px] font-semibold leading-none">Day {ramadanDay}</div>
            </div>
          )}
        </div>
        <div className="relative mt-2">
          <SunArc p={p} now={isToday ? now : p.dhuhr} nextKey={isToday ? nextKey : "dhuhr"} />
        </div>
        <div className="relative mt-1 flex items-center justify-between gap-2 text-xs text-on-lapis-muted">
          <button type="button" aria-label="Previous day" onClick={() => setOffset(offset - 1)} className="inline-flex size-10 items-center justify-center rounded-md border border-gold-line text-on-lapis">
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </button>
          <button type="button" onClick={() => setOffset(0)} disabled={isToday} className="min-h-10 px-2 font-semibold text-on-lapis disabled:opacity-90">
            {isToday ? "Today" : "Back to today"} · {longDate(date)}
          </button>
          <button type="button" aria-label="Next day" onClick={() => setOffset(offset + 1)} className="inline-flex size-10 items-center justify-center rounded-md border border-gold-line text-on-lapis">
            <ChevronRight className="size-4 rtl:rotate-180" />
          </button>
        </div>
      </section>

      {/* Sehri / Iftar */}
      {inRamadan && (
        <div {...mo("rise", 0.3, "grid grid-cols-2 gap-2")}>
          <div className="rounded-lg border border-rule bg-vellum p-3.5">
            <Eyebrow>Sehri ends</Eyebrow>
            <div className="mt-1 font-display text-[26px] font-semibold tabular-nums text-ink">{fmtClock(p.fajr)}</div>
            <p className="text-xs text-ink-muted">at Fajr</p>
          </div>
          <div className="rounded-lg border border-vermillion bg-vellum p-3.5">
            <Eyebrow tone="vermillion">Iftar</Eyebrow>
            <div className="mt-1 font-display text-[26px] font-semibold tabular-nums text-vermillion">{fmtClock(p.maghrib)}</div>
            <p className="text-xs text-ink-muted">at Maghrib</p>
          </div>
        </div>
      )}

      {/* the day's prayers */}
      <section className="flex flex-col">
        <h2 className="mb-1.5 font-display text-[19px] text-ink">{isToday ? "Today's prayers" : "Prayers"}</h2>
        <ul className="ruled">
          {ROWS.map((r, i) => {
            const m = p[r.key];
            const isNext = isToday && r.key === nextKey && r.key !== "sunrise";
            const past = isToday && m <= now && !isNext;
            const name = r.key === "dhuhr" && friday ? "Jumu'ah" : r.en;
            return (
              <li key={r.key} {...mo("rise", 0.4 + i * 0.08, cn("flex min-h-[60px] items-center gap-3", isNext && "-mx-2 bg-wash-row px-2"), { animationDuration: ".7s" })}>
                <span aria-hidden="true" className="relative flex size-7 shrink-0 items-center justify-center">
                  {isNext && <span className="tq-loop absolute inset-0 rounded-[50%] border-[1.5px] border-lapis" style={{ animation: "tq-pulse 2.2s ease-out infinite" }} />}
                  <span className={cn("size-2.5 rotate-45", isNext ? "bg-lapis" : past ? "bg-gold" : "border-[1.5px] border-gold")} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className={cn("text-[16px] font-semibold leading-tight", r.key === "sunrise" ? "text-ink-muted" : "text-ink")}>{name}</span>
                  <span className="text-xs text-ink-muted">{r.note}{r.key === "asr" ? ` · ${times.madhab === "Hanafi" ? "Hanafi" : "Shafi'i"}` : ""}</span>
                </div>
                <span lang="ar" dir="rtl" className="amiri text-xl text-gold-text">{r.ar}</span>
                <span className={cn("w-[78px] text-end text-[16px] font-semibold tabular-nums", isNext ? "text-lapis" : past ? "text-ink-muted" : "text-ink")}>{fmtClock(m)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Hanafi / Shafi'i */}
      <Panel {...mo("rise", 0.5, "space-y-3")}>
        <div>
          <Eyebrow>Asr prayer</Eyebrow>
          <h2 className="font-display text-[19px] text-ink">Hanafi or Shafi&apos;i?</h2>
        </div>
        <div role="radiogroup" aria-label="Asr calculation" className="relative grid grid-cols-2 rounded-md border border-ink bg-parchment p-0.5">
          <span aria-hidden="true" className="absolute inset-y-0.5 start-0.5 w-[calc(50%-2px)] rounded-[3px] bg-lapis transition-transform duration-500 ease-[cubic-bezier(.2,.7,.2,1)]" style={{ transform: `translateX(${profile.madhab === "Hanafi" ? 0 : "100%"})` }} />
          {(["Hanafi", "Shafi"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={profile.madhab === m} onClick={() => pickMadhab(m)} className={cn("relative z-10 min-h-11 px-2 text-[15px] font-semibold transition-colors duration-300", profile.madhab === m ? "text-on-lapis" : "text-ink")}>
              {m === "Hanafi" ? "Hanafi" : "Shafi'i"}
            </button>
          ))}
        </div>
        <AsrShadow madhab={profile.madhab} />
        <div key={profile.madhab} className="tq-rise grid grid-cols-2 gap-2 text-center">
          <div className="rounded-md border border-lapis p-2.5">
            <p className="text-xs text-ink-muted">Your Asr ({profile.madhab === "Hanafi" ? "Hanafi" : "Shafi'i"})</p>
            <p className="font-display text-2xl font-semibold tabular-nums text-lapis">{fmtClock(p.asr)}</p>
          </div>
          <div className="rounded-md border border-rule p-2.5">
            <p className="text-xs text-ink-muted">{other === "Hanafi" ? "Hanafi" : "Shafi'i"} would be</p>
            <p className="font-display text-2xl font-semibold tabular-nums text-ink">{fmtClock(asrOther)}</p>
            <p className="text-[11px] text-ink-muted">{Math.abs(asrOther - p.asr)} min {asrOther > p.asr ? "later" : "earlier"}</p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-ink-muted">
          Shafi&apos;i, Maliki and Hanbali: Asr starts when an object&apos;s shadow is as long as the object. Hanafi: when it is twice as long, so Asr is later. Other prayers do not change.
        </p>
        {changed && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-gold bg-gold-wash p-2.5">
            <p className="text-xs text-ink">Asr changed. Update your plan so your reading times avoid the new prayer time.</p>
            <Button size="sm" onClick={() => { rebuildPlan("Asr calculation changed"); setChanged(false); toast.success("Plan updated"); }}>
              <RefreshCw className="me-1 size-3.5" /> Update
            </Button>
          </div>
        )}
      </Panel>

      <p className="text-xs text-ink-muted">
        {METHOD_LABEL[times.method]}. Times are worked out on your phone and can differ from your masjid by a few minutes. Match your masjid in <Link href="/settings" className="underline underline-offset-2">Settings</Link>.
      </p>

      {/* the 30-day sheet */}
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-[19px] text-ink">Sehri, Iftar &amp; prayers for all 30 days</h2>
        <Panel className="p-3">
          <PrayerTable times={table} todayISO={app.todayISO} />
        </Panel>
      </section>
    </div>
  );
}
