"use client";
import type { CSSProperties } from "react";
import type { PrayerMinutes } from "@/lib/engine";

const CX = 150;
const CY = 140;
const R = 112;
const pt = (p: number, r = R) => ({ x: CX - r * Math.cos(Math.PI * p), y: CY - r * Math.sin(Math.PI * p) });

/**
 * The prayer day as an arch, Fajr on the left to Isha on the right. A sun (or, at night, a moon) rides the arch to the
 * current moment. On mount the arch draws itself and the sun travels from Fajr to now (transform / stroke only).
 */
export function SunArc({ p, now, nextKey }: { p: PrayerMinutes; now: number; nextKey: string }) {
  const t0 = p.fajr;
  const t1 = p.isha;
  const frac = (m: number) => Math.max(0, Math.min(1, (m - t0) / (t1 - t0)));
  const marks: { key: string; label: string; m: number }[] = [
    { key: "fajr", label: "Fajr", m: p.fajr },
    { key: "sunrise", label: "Sunrise", m: p.sunrise },
    { key: "dhuhr", label: "Dhuhr", m: p.dhuhr },
    { key: "asr", label: "Asr", m: p.asr },
    { key: "maghrib", label: "Maghrib", m: p.maghrib },
    { key: "isha", label: "Isha", m: p.isha },
  ];
  const deg = frac(now) * 180;
  const daylight = now >= p.sunrise && now < p.maghrib;
  const sunStyle = { transformOrigin: `${CX}px ${CY}px`, transform: `rotate(${deg}deg)`, "--sun": `${deg}deg`, animation: "tq-sun 2.4s var(--ease-out-soft) .6s both" } as CSSProperties;
  return (
    <svg viewBox="0 0 300 168" className="w-full" role="img" aria-label="Today's prayers along the sun's path from Fajr to Isha">
      <line x1="18" y1={CY} x2="282" y2={CY} style={{ stroke: "var(--gold-line)" }} strokeWidth="0.8" strokeDasharray="2 4" />
      <path d={`M${pt(0).x},${pt(0).y} A${R} ${R} 0 0 1 ${pt(1).x},${pt(1).y}`} fill="none" className="tq-draw" style={{ stroke: "var(--gold-line)", animationDuration: "1.8s", "--d": ".2s" } as CSSProperties} strokeWidth="1.5" />
      {marks.map((k, i) => {
        const f = frac(k.m);
        const a = pt(f, R - 5);
        const b = pt(f, R + 5);
        const l = pt(f, R - 24);
        const next = k.key === nextKey;
        return (
          <g key={k.key} className="tq-fade" style={{ "--d": `${0.5 + i * 0.12}s` } as CSSProperties}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={{ stroke: next ? "var(--gold-bright)" : "var(--gold-line)" }} strokeWidth={next ? 3 : 1.6} />
            <text x={l.x} y={l.y} textAnchor="middle" dominantBaseline="middle" fontSize="9.5" fontWeight={next ? 700 : 500} style={{ fill: next ? "var(--gold-bright)" : "var(--on-lapis-muted)" }}>
              {k.label}
            </text>
          </g>
        );
      })}
      <g style={sunStyle}>
        {daylight ? (
          <g transform={`translate(${pt(0).x} ${pt(0).y})`}>
            <circle r="9" style={{ fill: "var(--gold-bright)" }} />
            <circle r="13" fill="none" strokeWidth="0.8" strokeDasharray="1.5 3" style={{ stroke: "var(--gold-bright)" }} />
          </g>
        ) : (
          <g transform={`translate(${pt(0).x} ${pt(0).y})`}>
            <circle r="9" style={{ fill: "var(--on-lapis)" }} />
            <circle r="7.5" cx="3.5" cy="-2" style={{ fill: "var(--lapis)" }} />
          </g>
        )}
      </g>
    </svg>
  );
}
