"use client";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

type Kind = "rise" | "fade" | "pop" | "grow" | "dock" | "stamp";

/**
 * Entrance animations play once per route visit. `entering` is true while the route is fresh; after `ms` it flips
 * to false, so anything that mounts later (a new log row, a list item re-keyed by data) renders without an entrance.
 * Dropping the class from an already-finished element is harmless: base styles are the final state.
 */
export function useMotion(ms = 5000) {
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setEntering(false), ms);
    return () => clearTimeout(id);
  }, [ms]);

  /** Props for an element: `{...mo("rise", .45, "base classes", { extra: "style" })}`. */
  return useMemo(
    () =>
      Object.assign(
        (kind: Kind | null, delay = 0, className?: string, style?: CSSProperties) => ({
          className: cn(className, entering && kind && `tq-${kind}`),
          style: (entering && kind ? ({ "--d": `${delay}s`, ...style } as CSSProperties) : style) as CSSProperties | undefined,
        }),
        { entering },
      ),
    [entering],
  );
}

export type Mo = ReturnType<typeof useMotion>;

/** Count-up for the Progress ring (rAF; the one JS-driven animation). Shows the real value at once under reduced motion. */
export function useCountUp(target: number, { delay = 500, duration = 1700 } = {}) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    const start = performance.now() + delay;
    const tick = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - start) / duration));
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, delay, duration]);
  return value;
}

/** Marks <html> while the tab is hidden so looping animations (.tq-loop) pause. Render once. */
export function useLoopPause() {
  useEffect(() => {
    const on = () => document.documentElement.classList.toggle("tq-hidden", document.visibilityState === "hidden");
    on();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
}
