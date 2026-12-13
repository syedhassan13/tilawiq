"use client";
import type { MadhabId } from "@/lib/prayer";

/** Why Asr differs: when an object's shadow is 1x its height (Shafi'i / standard) or 2x (Hanafi). The shadow and the sun glide between the two. */
export function AsrShadow({ madhab }: { madhab: MadhabId }) {
  const hanafi = madhab === "Hanafi";
  const T = "transform .7s var(--ease-out-soft)";
  return (
    <svg viewBox="0 -24 300 154" className="w-full" role="img" aria-label={hanafi ? "Hanafi Asr: the shadow is twice as long as the object" : "Shafi'i Asr: the shadow is as long as the object"}>
      <line x1="10" y1="104" x2="290" y2="104" style={{ stroke: "var(--ink-muted)" }} strokeWidth="1.2" />
      {/* shadow (grows from the foot of the stick) */}
      <rect x="92" y="102" width="150" height="5" rx="1" style={{ fill: "var(--ink)", transformOrigin: "92px 104px", transform: `scaleX(${hanafi ? 1 : 0.5})`, transition: T, opacity: 0.85 }} />
      {/* stick */}
      <rect x="90" y="44" width="4" height="60" style={{ fill: "var(--lapis)" }} />
      {/* ray + sun, rotating about the top of the stick */}
      <g style={{ transformOrigin: "92px 44px", transform: `rotate(${hanafi ? -18.4 : 0}deg)`, transition: T }}>
        <line x1="92" y1="44" x2="42" y2="-6" style={{ stroke: "var(--gold)" }} strokeWidth="1.2" strokeDasharray="3 3" />
        <circle cx="36" cy="-12" r="8" style={{ fill: "var(--gold)" }} />
      </g>
      <text x="92" y="122" fontSize="10" textAnchor="start" style={{ fill: "var(--ink-muted)" }}>object</text>
      <text x={hanafi ? 242 : 167} y="122" fontSize="10" textAnchor="end" style={{ fill: "var(--ink-muted)", transition: "none" }}>
        shadow = {hanafi ? "2 ×" : "1 ×"} the height
      </text>
    </svg>
  );
}
