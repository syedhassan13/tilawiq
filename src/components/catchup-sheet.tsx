"use client";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { acceptOption, getDayNo, replanOptions } from "@/lib/actions";
import { useStore } from "@/lib/store";
import { Pill } from "./ui-kit";
import type { CatchUpOption } from "@/lib/engine";

function DayBars({ option, original, fromDay }: { option: CatchUpOption; original: number[]; fromDay: number }) {
  const days = option.plan.days.slice(0, 16);
  const max = Math.max(1, ...days.map((d, i) => Math.max(d.minutes, original[i] ?? 0)));
  return (
    <div className="mt-3" aria-label="Daily reading minutes: new plan (gold) vs. old plan (outline)">
      <div className="flex h-14 items-end gap-[3px]">
        {days.map((d, i) => (
          <div key={d.dayNo} className="relative flex-1" title={`Day ${d.dayNo}: ${Math.round(d.minutes)} min (was ${Math.round(original[i] ?? 0)})`}>
            <div className="absolute bottom-0 w-full rounded-t-sm border border-cream/40" style={{ height: `${((original[i] ?? 0) / max) * 100}%` }} />
            <div className={`absolute bottom-0 w-full rounded-t-sm ${d.overCapacity ? "bg-red-400" : "bg-gold"}`} style={{ height: `${(d.minutes / max) * 100}%`, opacity: 0.85 }} />
          </div>
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-muted-foreground">
        <span>Day {fromDay}</span>
        <span>gold = new · outline = old</span>
        <span>Day {Math.min(30, fromDay + days.length - 1)}</span>
      </div>
    </div>
  );
}

export function CatchUpSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const profile = useStore((s) => s.profile);
  const plan = useStore((s) => s.plan);
  const logs = useStore((s) => s.logs);
  const overrides = useStore((s) => s.overrides);
  const dayOffset = useStore((s) => s.dayOffset);
  const [words, setWords] = useState<{ intro: string; texts: Record<string, string>; provider: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  // recompute whenever the sheet opens or relevant data changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const res = useMemo(() => (open ? replanOptions() : null), [open, plan, logs, overrides, dayOffset]);
  const fromDay = open ? Math.max(1, Math.min(30, getDayNo())) : 1;
  const original = useMemo(() => (plan ? plan.days.filter((d) => d.dayNo >= fromDay).map((d) => d.targetMin) : []), [plan, fromDay]);

  useEffect(() => {
    if (!open || !res || res.options.length === 0) return;
    let live = true;
    setLoading(true);
    setWords(null);
    fetch("/api/ai/explain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        lang: profile.uiLang,
        tier: profile.tier,
        behindPages: res.behindPages,
        options: res.options.map((o) => ({ id: o.id, title: o.title, summary: o.summary, finishDay: o.finishDay, maxIncreasePct: Math.round(o.maxIncrease * 100), facts: o.facts })),
      }),
    })
      .then((r) => r.json())
      .then((j) => live && j.ok && setWords({ intro: j.intro, texts: Object.fromEntries(j.options.map((o: { id: string; text: string }) => [o.id, o.text])), provider: j.provider }))
      .catch(() => {})
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [open, res, profile.uiLang, profile.tier]);

  function apply(o: CatchUpOption) {
    acceptOption(o);
    toast.success(`Plan updated — you still finish on day ${o.finishDay}.`);
    setConfirm(null);
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-3xl border-gold/30 bg-[#0B3B2E] px-4 pb-8 pt-5">
        <SheetHeader className="p-0 text-start">
          <SheetTitle className="font-display text-2xl text-cream">{res && res.behindMin > 0.5 ? "Let's catch up, gently" : "Re-flow your plan"}</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            {loading ? <span className="inline-flex items-center gap-1"><Loader2 className="size-3 animate-spin" /> Writing this up…</span> : (words?.intro ?? "Every option below still finishes by day 30. The numbers come from the scheduler on your device.")}
          </SheetDescription>
        </SheetHeader>

        {!res || res.options.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">You&apos;re on track — nothing to catch up.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {res.behindMin > 0.5 && (
              <p className="text-sm text-cream">
                You&apos;re about <b className="text-gold">{Math.max(1, Math.round(res.behindPages))} page{Math.round(res.behindPages) === 1 ? "" : "s"}</b> behind ({Math.round(res.behindMin)} min of reading).
              </p>
            )}
            {res.options.map((o) => {
              const recommended = o.id === res.recommended;
              return (
                <div key={o.id} className={`rounded-2xl border p-3.5 ${recommended ? "border-gold bg-gold/10" : "border-border bg-black/15"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-lg text-cream">{o.title}</p>
                    {recommended && <Pill tone="gold">Recommended</Pill>}
                    <Pill>Done by day {o.finishDay}</Pill>
                    <Pill tone={o.needsAcceptance ? "warn" : "good"}>{o.maxIncrease > 0.005 ? `+${Math.round(o.maxIncrease * 100)}% max/day` : "no extra load"}</Pill>
                  </div>
                  <p className="mt-1.5 text-sm text-cream/90">{words?.texts[o.id] ?? o.summary}</p>
                  <DayBars option={o} original={original} fromDay={fromDay} />
                  {o.needsAcceptance && (
                    <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-200">
                      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                      {o.plan.status === "infeasible" ? "This is more than your free time allows." : "This goes beyond the +25% a day we normally allow."} You can still choose it.
                    </p>
                  )}
                  {confirm === o.id ? (
                    <div className="mt-3 flex gap-2">
                      <Button className="flex-1" onClick={() => apply(o)}>Yes, apply</Button>
                      <Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button>
                    </div>
                  ) : (
                    <Button className="mt-3 w-full" variant={recommended ? "default" : "outline"} onClick={() => (o.needsAcceptance ? setConfirm(o.id) : apply(o))}>
                      {o.needsAcceptance ? "Accept the extra load" : "Use this plan"}
                    </Button>
                  )}
                </div>
              );
            })}
            {words && (
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Sparkles className="size-3" /> Wording by {words.provider === "template" ? "built-in templates" : words.provider.split(":")[0]} · numbers by the scheduler
              </p>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
