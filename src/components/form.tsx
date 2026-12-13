"use client";
import { cn } from "@/lib/utils";
import { hhmm, parseHHMM } from "@/lib/engine";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

const inputCls = "h-11 w-full rounded-md border border-ink-muted bg-vellum px-3 text-base text-ink outline-none transition focus:border-lapis focus:ring-2 focus:ring-lapis/30";

export function NativeSelect({ value, onChange, options, className, ariaLabel }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string; ariaLabel?: string }) {
  return (
    <select aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} className={cn(inputCls, "appearance-none bg-[length:1rem] pr-8", className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-vellum text-ink">
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputCls, props.className)} />;
}

/** <input type=time> bound to minutes since midnight. */
export function TimeInput({ value, onChange, ariaLabel, className }: { value: number; onChange: (m: number) => void; ariaLabel?: string; className?: string }) {
  return <input aria-label={ariaLabel} type="time" value={hhmm(value)} onChange={(e) => e.target.value && onChange(parseHHMM(e.target.value))} className={cn(inputCls, "w-auto min-w-[7rem]", className)} />;
}

export function Chip({ active, onClick, children, className }: { active?: boolean; onClick?: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn("min-h-10 rounded-md border px-3 py-1.5 text-sm transition-colors", active ? "border-lapis bg-lapis font-semibold text-on-lapis" : "border-ink bg-transparent text-ink hover:bg-wash-row", className)}>
      {children}
    </button>
  );
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
