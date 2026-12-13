import { cn } from "@/lib/utils";

/** Vellum card with a hairline rule border. 4px corners, no shadow or blur. */
export function Panel({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-lg border border-rule bg-vellum p-4", className)} {...p}>
      {children}
    </div>
  );
}

/** Small caps label above a block ("Next sitting", "Will it fit?"). */
export function Eyebrow({ children, tone = "gold", className }: { children: React.ReactNode; tone?: "gold" | "vermillion" | "lapis"; className?: string }) {
  const c = { gold: "text-gold-text", vermillion: "text-vermillion", lapis: "text-lapis" }[tone];
  return <div className={cn("eyebrow", c, className)}>{children}</div>;
}

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-2 mt-6 flex items-baseline justify-between", className)}>
      <h2 className="font-display text-[19px] leading-tight text-ink">{children}</h2>
      {action}
    </div>
  );
}

/** Rectangular status tag (replaces the old rounded pills). */
export function Tag({ children, tone = "default", className }: { children: React.ReactNode; tone?: "default" | "gold" | "warn" | "good" | "bad" | "lapis"; className?: string }) {
  const tones = {
    default: "border-ink text-ink",
    gold: "border-gold text-ink",
    lapis: "border-lapis text-lapis",
    warn: "border-gold-text text-gold-text",
    good: "border-lapis text-lapis",
    bad: "border-vermillion text-vermillion",
  } as const;
  return <span className={cn("inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-semibold", tones[tone], className)}>{children}</span>;
}
/** @deprecated use Tag */
export const Pill = Tag;

/** Flat load meter: gold fill on a parchment track, lapis marker at 100 % of capacity. */
export function LoadMeter({ load, status }: { load: number; status: "comfortable" | "tight" | "infeasible" }) {
  const pct = Math.min(130, Math.round((Number.isFinite(load) ? load : 1.3) * 100));
  return (
    <div>
      <div className="relative h-3 rounded-[1px] bg-track">
        <div className={cn("h-full rounded-[1px]", status === "infeasible" ? "bg-vermillion" : "bg-gold")} style={{ width: `${Math.min(100, (pct / 130) * 100)}%` }} />
        <div className="absolute -inset-y-0.5 w-0.5 bg-lapis" style={{ left: `${(100 / 130) * 100}%` }} title="100% capacity" />
        <div className="absolute inset-y-0 w-px bg-ink-muted" style={{ left: `${(85 / 130) * 100}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-ink-muted">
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
      <p className="font-display text-lg text-ink">{title}</p>
      {body && <p className="mt-1 text-sm text-ink-muted">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </Panel>
  );
}
