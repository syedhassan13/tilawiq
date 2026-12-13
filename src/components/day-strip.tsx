import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { Mo } from "@/components/motion";

export interface DayStripProps {
  fajr: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
  /** minutes before Fajr where Sehri starts */
  sehriLead: number;
  /** Taraweeh block, if the user prays it */
  taraweeh: { start: number; end: number } | null;
  sessions: { start: number; end: number }[];
  labels: { fajr: string; dhuhr: string; asr: string; isha: string; iftar: string; taraweeh: string; sehri: string };
  /** entrance-animation helper from useMotion(); omit for a static strip */
  mo?: Mo;
}

/**
 * "Your day": a time-axis from Sehri to Taraweeh. Parchment band = fasting day, lapis = night, gold bars = planned sittings,
 * ticks = prayers, vermillion tick = Iftar. Always laid out left-to-right, like a clock face.
 */
const minutesNow = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

export function DayStrip({ fajr, dhuhr, asr, maghrib, isha, sehriLead, taraweeh, sessions, labels, mo }: DayStripProps) {
  const [now, setNow] = useState(minutesNow);
  useEffect(() => {
    const id = setInterval(() => setNow(minutesNow()), 60_000);
    return () => clearInterval(id);
  }, []);
  const t0 = fajr - sehriLead;
  const t1 = Math.max(isha + 15, taraweeh?.end ?? 0);
  const span = t1 - t0;
  const pct = (m: number) => `${Math.max(0, Math.min(100, ((m - t0) / span) * 100))}%`;
  const width = (a: number, b: number) => `${Math.max(0, ((Math.min(b, t1) - Math.max(a, t0)) / span) * 100)}%`;
  const tick = (m: number, h: number) => <div key={`${m}-${h}`} className="absolute top-7 w-px bg-ink-muted" style={{ left: pct(m), height: h }} />;
  const label = (m: number, text: string, top: number, cls?: string) => (
    <div key={text} className={cn("absolute -translate-x-1/2 whitespace-nowrap text-center text-[11px] text-ink-muted", cls)} style={{ left: pct(m), top }}>
      {text}
    </div>
  );
  return (
    <div dir="ltr" className="relative h-[66px] w-full" role="img" aria-label="Your day from Sehri to Taraweeh">
      {/* bands */}
      <div className="absolute left-0 top-0 h-7 rounded-s-md bg-lapis-deep" style={{ width: width(t0, fajr) }} title={labels.sehri} />
      <div className="absolute top-0 h-7 bg-track" style={{ left: pct(fajr), width: width(fajr, maghrib) }} />
      <div className="absolute top-0 h-7 rounded-e-md bg-lapis" style={{ left: pct(maghrib), width: width(maghrib, t1) }} />
      {taraweeh && (
        <div
          {...(mo ? mo("fade", 1.5, "absolute top-[5px] h-[18px] rounded-sm border border-dashed border-gold-line", { left: pct(taraweeh.start), width: width(taraweeh.start, taraweeh.end), animationDuration: "1s" }) : { className: "absolute top-[5px] h-[18px] rounded-sm border border-dashed border-gold-line", style: { left: pct(taraweeh.start), width: width(taraweeh.start, taraweeh.end) } })}
          title={labels.taraweeh}
        />
      )}
      {/* planned sittings */}
      {sessions.map((s, i) => (
        <div key={i} {...(mo ? mo("grow", 0.9 + i * 0.15, "absolute top-1 h-5 min-w-[3px] rounded-sm bg-gold", { left: pct(s.start), width: width(s.start, s.end) }) : { className: "absolute top-1 h-5 min-w-[3px] rounded-sm bg-gold", style: { left: pct(s.start), width: width(s.start, s.end) } })} />
      ))}
      {/* ticks + labels */}
      {tick(fajr, 8)}
      {tick(dhuhr, 8)}
      {tick(asr, 8)}
      {tick(maghrib, 20)}
      {tick(isha, 8)}
      {label(fajr, labels.fajr, 38)}
      {label(dhuhr, labels.dhuhr, 38)}
      {label(asr, labels.asr, 38)}
      {label(isha, labels.isha, 38)}
      {label(maghrib, labels.iftar, 50, "font-semibold !text-vermillion")}
      {/* "now": hairline + dot with a slow pulse ring; hidden outside Sehri..end of strip */}
      {now >= t0 && now <= t1 && (
        <div aria-hidden="true" className="pointer-events-none absolute" style={{ left: pct(now), top: -4 }}>
          <div className="absolute -translate-x-1/2 bg-vermillion" style={{ width: 2, height: 32, top: 0 }} />
          <span className="tq-loop absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-[1.5px] border-vermillion" style={{ top: 0, animation: "tq-pulse 1.8s ease-out infinite" }} />
          <span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-vermillion" style={{ top: 0 }} />
        </div>
      )}
    </div>
  );
}
