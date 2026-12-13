/** Tilawiq mark: open Mushaf under a gold mihrab arch with a crescent. Pure SVG so it stays crisp and tiny. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M32 4c9 6 15 13 15 22v6H17v-6c0-9 6-16 15-22Z" stroke="#D4A24C" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M36.5 14.5a7 7 0 1 0 0 12 5.6 5.6 0 1 1 0-12Z" fill="#E7C27E" />
      <circle cx="42.5" cy="15.5" r="1.1" fill="#E7C27E" />
      <path d="M8 36c8-3 16-2 24 3 8-5 16-6 24-3v15c-8-3-16-2-24 3-8-5-16-6-24-3V36Z" fill="#F5EBD3" stroke="#D4A24C" strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 39v15" stroke="#D4A24C" strokeWidth="1.6" />
      <path d="M13 41.5c5-1 9 0 14 2.2M13 46c5-1 9 0 14 2.2M51 41.5c-5-1-9 0-14 2.2M51 46c-5-1-9 0-14 2.2" stroke="#0B3B2E" strokeOpacity=".35" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size + 8} />
      <span className="font-display font-semibold tracking-wide text-cream" style={{ fontSize: size }}>
        Tilawiq
      </span>
    </span>
  );
}
