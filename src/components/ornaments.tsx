import { cn } from "@/lib/utils";

/**
 * Mushaf & Moonlight motifs. All colour comes from the CSS custom properties in globals.css
 * (passed as `var(--token)`), so the palette is defined in exactly one place.
 */
export const STAR_POINTS = "0,-46 13.5,-32.5 32.5,-32.5 32.5,-13.5 46,0 32.5,13.5 32.5,32.5 13.5,32.5 0,46 -13.5,32.5 -32.5,32.5 -32.5,13.5 -46,0 -32.5,-13.5 -32.5,-32.5 -13.5,-32.5";

type Tok = string; // a CSS value such as "var(--gold)" or "none"
export const tok = (name: string): Tok => `var(--${name})`;

/** 8-point Rub el Hizb star. `children` is centred over it (day number, session number...). */
export function Star({
  size = 30,
  fill = "none",
  stroke = tok("gold"),
  strokeWidth = 4,
  dash,
  halfFill,
  children,
  className,
  label,
}: {
  size?: number;
  fill?: Tok;
  stroke?: Tok;
  strokeWidth?: number;
  dash?: string;
  /** fills the lower half (a "partial" day) */
  halfFill?: Tok;
  children?: React.ReactNode;
  className?: string;
  label?: string;
}) {
  const clip = `half-${size}-${String(halfFill ?? "x").replace(/\W/g, "")}`;
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg width={size} height={size} viewBox="-50 -50 100 100" className="absolute inset-0" aria-hidden="true">
        {halfFill && (
          <defs>
            <clipPath id={clip}>
              <rect x="-50" y="0" width="100" height="50" />
            </clipPath>
          </defs>
        )}
        <polygon points={STAR_POINTS} style={{ fill, stroke, strokeWidth }} strokeDasharray={dash} strokeLinejoin="round" />
        {halfFill && <polygon points={STAR_POINTS} style={{ fill: halfFill }} clipPath={`url(#${clip})`} />}
      </svg>
      {children != null && <span className="relative flex flex-col items-center">{children}</span>}
    </span>
  );
}

/** Path of the lit part of the moon for night `day` (1..30) on a disc of radius r. */
export function moonPath(day: number, r: number): string {
  const p = (((day - 1) % 30) + 1) / 29.5;
  const rx = Math.abs(Math.cos(2 * Math.PI * p)) * r;
  const waxing = p < 0.5;
  const illum = (1 - Math.cos(2 * Math.PI * p)) / 2;
  const gibbous = illum > 0.5;
  const f = (n: number) => n.toFixed(2);
  if (waxing) return `M0,${-r} A${r} ${r} 0 0 1 0,${r} A${f(rx)} ${r} 0 0 ${gibbous ? 1 : 0} 0,${-r} Z`;
  return `M0,${-r} A${r} ${r} 0 0 0 0,${r} A${f(rx)} ${r} 0 0 ${gibbous ? 0 : 1} 0,${-r} Z`;
}

/** Moon for the current night of Ramadan, ringed with a dotted gold line (Today hero). */
export function Moon({ day, size = 86, label, ring = true }: { day: number; size?: number; label?: string; ring?: boolean }) {
  const r = 34;
  return (
    <svg width={size} height={size} viewBox="-43 -43 86 86" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="shrink-0">
      {ring && <circle r="40" fill="none" style={{ stroke: tok("gold-line") }} strokeWidth="0.8" strokeDasharray="1.5 3" />}
      <circle r={r} style={{ fill: tok("lapis-soft") }} />
      <path d={moonPath(day, r)} style={{ fill: tok("gold-bright") }} />
    </svg>
  );
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d]);

/** Gold star + red-ink circle + Arabic-Indic ayah number. Inline, sits in the line of text. */
export function AyahMarker({ n, size = 34 }: { n: number; size?: number }) {
  return (
    <span className="relative inline-flex items-center justify-center align-middle" style={{ width: size, height: size }} role="img" aria-label={`Ayah ${n}`}>
      <svg width={size} height={size} viewBox="-50 -50 100 100" className="absolute inset-0" aria-hidden="true">
        <polygon points={STAR_POINTS} style={{ fill: tok("vellum"), stroke: tok("gold") }} strokeWidth="4" strokeLinejoin="round" />
        <circle r="24" fill="none" style={{ stroke: tok("vermillion") }} strokeWidth="2" />
      </svg>
      <span className="amiri relative leading-none text-vermillion" style={{ fontSize: Math.round(size * 0.47) }} aria-hidden="true">
        {arabicNumber(n)}
      </span>
    </span>
  );
}

/** Hexagonal surah cartouche (lapis plate, gold hairline) behind the Arabic surah name. */
export function Cartouche({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto flex h-[52px] w-full max-w-[300px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 300 52" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d="M26,2 H274 L298,26 L274,50 H26 L2,26 Z" style={{ fill: tok("lapis"), stroke: tok("gold-line") }} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path d="M30,7 H270 L289,26 L270,45 H30 L11,26 Z" fill="none" style={{ stroke: tok("gold-line") }} strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="amiri relative text-[22px] font-bold text-gold-bright" lang="ar" dir="rtl">
        {children}
      </span>
    </div>
  );
}

/** Thin divider with three diamonds, used between ayahs on the reader page. */
export function DiamondRule({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex items-center justify-center gap-2", className)}>
      <span className="h-px w-[70px] bg-rule" />
      <span className="size-[5px] rotate-45 bg-gold" />
      <span className="size-[7px] rotate-45 border border-vermillion" />
      <span className="size-[5px] rotate-45 bg-gold" />
      <span className="h-px w-[70px] bg-rule" />
    </div>
  );
}

/** Small rotated square: filled when a sitting is done. */
export function Diamond({ filled, size = 10 }: { filled?: boolean; size?: number }) {
  return <span aria-hidden="true" className="inline-block rotate-45 border-[1.5px] border-gold-bright" style={{ width: size, height: size, background: filled ? tok("gold-bright") : "transparent" }} />;
}

/** Lapis mihrab arch with crescent, stars and a zig-zag hem: the Welcome screen emblem. */
export function MihrabArch({ children }: { children?: React.ReactNode }) {
  return (
    <div className="relative h-[352px] w-[300px] shrink-0">
      <svg width="300" height="352" viewBox="0 0 300 352" className="absolute inset-0" aria-hidden="true">
        <path d="M0,352 V140 A170 170 0 0 1 150,0 A170 170 0 0 1 300,140 V352 Z" style={{ fill: tok("lapis") }} />
        <path d="M10,352 V142 A160 160 0 0 1 150,12 A160 160 0 0 1 290,142 V352" fill="none" style={{ stroke: tok("gold-line") }} strokeWidth="1.5" />
        <path d="M18,352 V144 A152 152 0 0 1 150,22 A152 152 0 0 1 282,144 V352" fill="none" style={{ stroke: tok("gold-line") }} strokeWidth="0.6" strokeDasharray="2 4" />
        <circle cx="150" cy="112" r="36" style={{ fill: tok("gold-bright") }} />
        <circle cx="164" cy="103" r="31" style={{ fill: tok("lapis") }} />
        <g style={{ fill: tok("gold-bright") }}>
          <circle cx="84" cy="96" r="1.6" />
          <circle cx="222" cy="80" r="2" />
          <circle cx="236" cy="150" r="1.4" />
          <circle cx="62" cy="170" r="1.2" />
          <circle cx="110" cy="58" r="1.2" />
          <circle cx="200" cy="190" r="1.2" />
        </g>
        <g transform="translate(214 116) scale(0.16)" style={{ fill: tok("gold-bright") }}>
          <polygon points={STAR_POINTS} />
        </g>
        <g transform="translate(0 300)" fill="none" style={{ stroke: tok("gold-line") }} strokeWidth="1">
          <path d="M30,24 L48,6 L66,24 L84,6 L102,24 L120,6 L138,24 L156,6 L174,24 L192,6 L210,24 L228,6 L246,24 L264,6 L270,12" />
        </g>
      </svg>
      <div className="absolute inset-x-0 top-[178px] flex flex-col items-center gap-0.5">{children}</div>
    </div>
  );
}

/** Four-line top edge used on the Welcome screen (lapis bar over a gold hairline). */
export function TopBar() {
  return (
    <div aria-hidden="true" className="absolute inset-x-0 top-0">
      <div className="h-1 bg-lapis" />
      <div className="mt-0.5 h-px bg-gold" />
    </div>
  );
}
