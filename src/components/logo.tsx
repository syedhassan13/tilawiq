/** Tilawiq mark: an eight-point star holding a crescent over an open Mushaf. The artwork lives in public/brand/. */
export function LogoMark({ size = 40 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small static SVG: next/image adds nothing here
  return <img src="/brand/tilawiq-mark.svg" width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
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
