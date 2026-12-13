import { cn } from "@/lib/utils";

export function Panel({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("card-glow rounded-2xl border border-border bg-card/90 p-4 backdrop-blur", className)} {...p}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-2 mt-6 flex items-end justify-between px-1", className)}>
      <h2 className="font-display text-xl font-semibold text-cream">{children}</h2>
      {action}
    </div>
  );
}

export function ProgressRing({ value, size = 120, stroke = 10, children, className }: { value: number; size?: number; stroke?: number; children?: React.ReactNode; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(245,235,211,0.12)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#gold)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset .6s ease" }}
        />
        <defs>
          <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#E7C27E" />
            <stop offset="1" stopColor="#D4A24C" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Pill({ children, tone = "default", className }: { children: React.ReactNode; tone?: "default" | "gold" | "warn" | "good" | "bad"; className?: string }) {
  const tones = {
    default: "bg-secondary text-cream",
    gold: "bg-gold/20 text-gold-soft border border-gold/40",
    warn: "bg-amber-500/15 text-amber-200 border border-amber-400/30",
    good: "bg-emerald-500/15 text-emerald-200 border border-emerald-400/30",
    bad: "bg-red-500/15 text-red-200 border border-red-400/30",
  } as const;
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}>{children}</span>;
}

export function LoadMeter({ load, status }: { load: number; status: "comfortable" | "tight" | "infeasible" }) {
  const pct = Math.min(130, Math.round((Number.isFinite(load) ? load : 1.3) * 100));
  const color = status === "comfortable" ? "#6FCF97" : status === "tight" ? "#F2C94C" : "#EB5757";
  return (
    <div>
      <div className="relative h-3 overflow-hidden rounded-full bg-black/25">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (pct / 130) * 100)}%`, background: color, transition: "width .5s" }} />
        <div className="absolute inset-y-0" style={{ left: `${(100 / 130) * 100}%`, width: 2, background: "rgba(245,235,211,.6)" }} title="100% capacity" />
        <div className="absolute inset-y-0" style={{ left: `${(85 / 130) * 100}%`, width: 1, background: "rgba(245,235,211,.35)" }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
        <span>0%</span>
        <span>85% comfortable</span>
        <span>100%</span>
      </div>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <Panel className="text-center">
      <p className="font-display text-lg text-cream">{title}</p>
      {body && <p className="mt-1 text-sm text-muted-foreground">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </Panel>
  );
}
