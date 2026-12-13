import type { CSSProperties } from "react";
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
  style,
  svgClass,
  svgStyle,
  childClass,
  childStyle,
  pulse,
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
  style?: CSSProperties;
  /** animation hooks for the polygon svg and the centred content (calendar cascade) */
  svgClass?: string;
  svgStyle?: CSSProperties;
  childClass?: string;
  childStyle?: CSSProperties;
  /** adds a pulsing outline ring in this stroke colour (today's star) */
  pulse?: { stroke: Tok; delay: number };
}) {
  const clip = `half-${size}-${String(halfFill ?? "x").replace(/\W/g, "")}`;
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size, ...style }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg width={size} height={size} viewBox="-50 -50 100 100" className={cn("absolute inset-0", svgClass)} style={svgStyle} aria-hidden="true">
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
      {pulse && (
        <svg width={size} height={size} viewBox="-50 -50 100 100" className="tq-loop pointer-events-none absolute inset-0" style={{ animation: `tq-pulse 2.2s ease-out ${pulse.delay}s infinite both` }} aria-hidden="true">
          <polygon points={STAR_POINTS} fill="none" style={{ stroke: pulse.stroke }} strokeWidth="3" strokeLinejoin="round" />
        </svg>
      )}
      {children != null && <span className={cn("relative flex flex-col items-center", childClass)} style={childStyle}>{children}</span>}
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

/**
 * Moon for the current night of Ramadan, ringed with a dotted gold line (Today hero).
 * Two stacked SVGs: the ring + unlit disc below, the lit part above. The top <svg> element is clipped
 * (clip-path on the HTML-level svg is reliable) and revealed right-to-left like a waxing moon.
 */
export function Moon({ day, size = 86, label, ring = true, wax = false, spin = false, delay = 0.5 }: { day: number; size?: number; label?: string; ring?: boolean; wax?: boolean; spin?: boolean; delay?: number }) {
  const r = 34;
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <svg width={size} height={size} viewBox="-43 -43 86 86" className="absolute inset-0" aria-hidden="true">
        {ring && <circle r="40" fill="none" className={cn("tq-svg", spin && "tq-loop")} style={{ stroke: tok("gold-line"), animation: spin ? "tq-spin 60s linear infinite" : undefined }} strokeWidth="0.8" strokeDasharray="1.5 3" />}
        <circle r={r} style={{ fill: tok("lapis-soft") }} />
      </svg>
      <svg width={size} height={size} viewBox="-43 -43 86 86" className={cn("absolute inset-0", wax && "tq-wax")} style={wax ? ({ "--d": `${delay}s` } as CSSProperties) : undefined} aria-hidden="true">
        <path d={moonPath(day, r)} style={{ fill: tok("gold-bright") }} />
      </svg>
    </span>
  );
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[+d]);

/** Gold star + red-ink circle + Arabic-Indic ayah number. Inline, sits in the line of text. */
export function AyahMarker({ n, size = 34, className, style }: { n: number; size?: number; className?: string; style?: CSSProperties }) {
  return (
    <span className={cn("relative inline-flex items-center justify-center align-middle", className)} style={{ width: size, height: size, ...style }} role="img" aria-label={`Ayah ${n}`}>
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
export function Cartouche({ children, animate = false }: { children: React.ReactNode; animate?: boolean }) {
  return (
    <div className="relative mx-auto flex h-[52px] w-full max-w-[300px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 300 52" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d="M26,2 H274 L298,26 L274,50 H26 L2,26 Z" className={animate ? "tq-fade" : undefined} style={{ fill: tok("lapis"), stroke: tok("gold-line"), "--d": ".3s" } as CSSProperties} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path d="M30,7 H270 L289,26 L270,45 H30 L11,26 Z" fill="none" className={animate ? "tq-draw" : undefined} style={{ stroke: tok("gold-line"), "--d": ".6s" } as CSSProperties} strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className={cn("amiri relative text-[22px] font-bold text-gold-bright", animate && "tq-rise")} style={animate ? ({ "--d": ".7s" } as CSSProperties) : undefined} lang="ar" dir="rtl">
        {children}
      </span>
    </div>
  );
}

/** Thin divider with three diamonds, used between ayahs on the reader page. */
export function DiamondRule({ className, animate = false, delay = 1.9 }: { className?: string; animate?: boolean; delay?: number }) {
  return (
    <div aria-hidden="true" className={cn("flex items-center justify-center gap-2", animate && "tq-fade", className)} style={animate ? ({ "--d": `${delay}s`, animationDuration: "1s" } as CSSProperties) : undefined}>
      <span className="h-px w-[70px] bg-rule" />
      <span className="size-[5px] rotate-45 bg-gold" />
      <span className={cn("size-[7px] rotate-45 border border-vermillion", animate && "tq-loop")} style={animate ? { animation: "tq-spin 8s linear infinite" } : undefined} />
      <span className="size-[5px] rotate-45 bg-gold" />
      <span className="h-px w-[70px] bg-rule" />
    </div>
  );
}

/** Small rotated square: filled when a sitting is done. */
export function Diamond({ filled, size = 10, className, style }: { filled?: boolean; size?: number; className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" className={cn("inline-block rotate-45 border-[1.5px] border-gold-bright", className)} style={{ width: size, height: size, background: filled ? tok("gold-bright") : "transparent", ...style }} />;
}

/** Lapis mihrab arch with crescent, stars and a zig-zag hem: the Welcome screen emblem (animated on mount). */
export function MihrabArch({ children }: { children?: React.ReactNode }) {
  const v = (o: Record<string, string>) => o as CSSProperties;
  const twinkle = (dur: number, delay: number): CSSProperties => ({ animation: `tq-twinkle ${dur}s ease-in-out ${delay}s infinite both` });
  return (
    <div className="tq-rise relative h-[352px] w-[300px] shrink-0" style={v({ animationDuration: "1s", "--d": "0s" })}>
      <svg width="300" height="352" viewBox="0 0 300 352" className="absolute inset-0" aria-hidden="true">
        <path d="M0,352 V140 A170 170 0 0 1 150,0 A170 170 0 0 1 300,140 V352 Z" style={{ fill: tok("lapis") }} />
        <path className="tq-draw" d="M10,352 V142 A160 160 0 0 1 150,12 A160 160 0 0 1 290,142 V352" fill="none" style={v({ stroke: tok("gold-line"), animationDuration: "2.4s", "--d": ".4s" })} strokeWidth="1.5" />
        <path className="tq-fade" d="M18,352 V144 A152 152 0 0 1 150,22 A152 152 0 0 1 282,144 V352" fill="none" style={v({ stroke: tok("gold-line"), animationDuration: "1.2s", "--d": "2s" })} strokeWidth="0.6" strokeDasharray="2 4" />
        <g className="tq-svg tq-loop" style={{ animation: "tq-fade 1.4s ease .5s both, tq-float 6s ease-in-out 2s infinite" }}>
          <circle cx="150" cy="112" r="36" style={{ fill: tok("gold-bright") }} />
          <circle cx="164" cy="103" r="31" style={{ fill: tok("lapis") }} />
        </g>
        <g style={{ fill: tok("gold-bright") }}>
          <circle className="tq-loop" cx="84" cy="96" r="1.6" style={twinkle(3.2, 0)} />
          <circle className="tq-loop" cx="222" cy="80" r="2" style={twinkle(4, 0.8)} />
          <circle className="tq-loop" cx="236" cy="150" r="1.4" style={twinkle(2.6, 1.4)} />
          <circle className="tq-loop" cx="62" cy="170" r="1.2" style={twinkle(3.6, 0.4)} />
          <circle className="tq-loop" cx="110" cy="58" r="1.2" style={twinkle(2.9, 2)} />
          <circle className="tq-loop" cx="200" cy="190" r="1.2" style={twinkle(3.3, 1.1)} />
        </g>
        <g transform="translate(214 116) scale(0.16)" style={{ fill: tok("gold-bright") }}>
          <polygon className="tq-svg tq-loop" points={STAR_POINTS} style={{ animation: "tq-spin 30s linear infinite" }} />
        </g>
        <g transform="translate(0 300)" fill="none" style={{ stroke: tok("gold-line") }} strokeWidth="1">
          <path className="tq-draw" style={v({ animationDuration: "2s", animationTimingFunction: "ease-out", "--d": "1.2s" })} d="M30,24 L48,6 L66,24 L84,6 L102,24 L120,6 L138,24 L156,6 L174,24 L192,6 L210,24 L228,6 L246,24 L264,6 L270,12" />
        </g>
      </svg>
      <div className="tq-rise absolute inset-x-0 top-[178px] flex flex-col items-center gap-0.5" style={v({ animationDuration: "1s", "--d": ".9s" })}>
        {children}
      </div>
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
