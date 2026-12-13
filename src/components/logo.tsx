/** Tilawiq mark: crescent under a lapis mihrab arch over an open Mushaf. Pure SVG, palette tokens only. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 3c10 6 17 14 17 24v7H15v-7c0-10 7-18 17-24Z" style={{ fill: "var(--lapis)", stroke: "var(--gold-line)" }} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M36.5 13.5a7 7 0 1 0 0 12 5.6 5.6 0 1 1 0-12Z" style={{ fill: "var(--gold-bright)" }} />
      <path d="M8 38c8-3 16-2 24 3 8-5 16-6 24-3v15c-8-3-16-2-24 3-8-5-16-6-24-3V38Z" style={{ fill: "var(--vellum)", stroke: "var(--gold)" }} strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 41v15" style={{ stroke: "var(--gold)" }} strokeWidth="1.6" />
    </svg>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size + 8} />
      <span className="font-display font-semibold tracking-wide text-ink" style={{ fontSize: size }}>
        Tilawiq
      </span>
    </span>
  );
}
