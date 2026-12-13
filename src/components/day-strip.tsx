import { cn } from "@/lib/utils";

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
}

/**
 * "Your day": a time-axis from Sehri to Taraweeh. Parchment band = fasting day, lapis = night, gold bars = planned sittings,
 * ticks = prayers, vermillion tick = Iftar. Always laid out left-to-right, like a clock face.
 */
export function DayStrip({ fajr, dhuhr, asr, maghrib, isha, sehriLead, taraweeh, sessions, labels }: DayStripProps) {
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
        <div className="absolute top-[5px] flex h-[18px] items-center justify-center overflow-hidden rounded-sm border border-dashed border-gold-line text-[8px] text-gold-bright" style={{ left: pct(taraweeh.start), width: width(taraweeh.start, taraweeh.end) }} title={labels.taraweeh} />
      )}
      {/* planned sittings */}
      {sessions.map((s, i) => (
        <div key={i} className="absolute top-1 h-5 min-w-[3px] rounded-sm bg-gold" style={{ left: pct(s.start), width: width(s.start, s.end) }} />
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
    </div>
  );
}
