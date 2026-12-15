"use client";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ReadingPref, Routine } from "@/lib/engine";
import { parseHHMM } from "@/lib/engine";
import { DAY_KEYS, type RoutineParse } from "@/lib/ai/schema";
import { BLOCK_META, uid } from "@/lib/routines";
import { authHeaders } from "@/lib/supabase/auth-header";
import { timesOf, type TimesCtx } from "@/lib/timetable";
import { Tag } from "./ui-kit";
import { Timeline } from "./routine-editor";

const COLORS = ["var(--lapis-soft)", "var(--lapis)", "var(--gold-line)", "var(--gold)", "var(--gold-text)", "var(--gold-wash)"];
const EXAMPLES = [
  ["English", "I work 9 to 5 and have uni on Mon and Wed 10 to 2. I sleep 11pm to 4am."],
  ["Story", "I sleep at 12, wake at 4:30, pray tahajjud, sehri at 5, fajr at 5:40, then uni 9 to 2"],
  ["Roman Urdu", "raat 12 baje so jata hun, saade 4 baje uthta hun, 9 se 5 office, fajr ke baad quran padhta hun"],
  ["اردو", "صبح ۹ سے ۵ دفتر، رات ۱۲ سے ۴ سونا، تراویح"],
];

export function toRoutines(parsed: RoutineParse): Routine[] {
  return parsed.routines.map((r, i) => ({
    id: uid("r"),
    name: r.name,
    color: COLORS[i % COLORS.length],
    days: r.days.map((d) => DAY_KEYS.indexOf(d)).sort(),
    blocks: r.blocks.map((b) => ({ id: uid("b"), type: b.type, label: b.label, start: parseHHMM(b.start), end: parseHHMM(b.end) })),
  }));
}

/** "I read Quran after Fajr / at 9pm" -> entries for the Best-time-to-read list. */
export function toReadingPrefs(prefs: RoutineParse["preferences"] | undefined): ReadingPref[] {
  return (prefs?.readingPrefs ?? []).map((r) => ({ id: uid("rp"), when: r.when, anchor: r.anchor, at: r.when === "exact" && r.time ? parseHHMM(r.time) : 0, minutes: r.minutes }));
}

export function AiRoutineImport({ onAdd, ctx }: { onAdd: (routines: Routine[], prefs?: RoutineParse["preferences"]) => void; ctx?: TimesCtx }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ data: RoutineParse; provider: string; fellBack: boolean; engine: "ai" | "rules" } | null>(null);
  // is the AI (Groq) switched on for this site? and which engine did the person pick
  const [ai, setAi] = useState<{ on: boolean; model: string | null } | null>(null);
  const [engine, setEngine] = useState<"ai" | "rules">("ai");
  useEffect(() => {
    let live = true;
    fetch("/api/ai/parse-routine")
      .then((r) => r.json())
      .then((j) => live && setAi({ on: !!j.ai, model: j.model ?? null }))
      .catch(() => live && setAi({ on: false, model: null }));
    return () => {
      live = false;
    };
  }, []);
  const useAi = engine === "ai" && ai?.on === true;
  // the person's real prayer times (Day 1) let "after fajr" and "sehri" land on their clock
  const prayer = useMemo(() => {
    if (!ctx) return undefined;
    try {
      const d = timesOf(ctx)[0];
      return { fajr: d.fajr, sunrise: d.sunrise, dhuhr: d.dhuhr, asr: d.asr, maghrib: d.maghrib, isha: d.isha };
    } catch {
      return undefined;
    }
  }, [ctx]);

  async function run() {
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/ai/parse-routine", { method: "POST", headers: await authHeaders(), body: JSON.stringify({ text, ctx: prayer, engine: useAi ? "ai" : "rules" }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Could not read that");
      requestAnimationFrame(() => document.getElementById("parsed-routine")?.scrollIntoView({block:"center"}));
      setRes({ ...j, engine: useAi ? "ai" : "rules" });
      if (useAi && j.fellBack) toast.message("The AI did not answer, so I used the built-in reader instead.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const routines = res ? toRoutines(res.data) : [];
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="How should I read your day?" className="grid grid-cols-2 gap-1 rounded-lg border border-rule bg-vellum p-1 text-sm">
        {([["ai", "Smart AI", ai?.on === false ? "not set up yet" : "Groq"], ["rules", "Built-in", "works offline"]] as const).map(([k, l, sub]) => (
          <button key={k} type="button" role="radio" aria-checked={engine === k} disabled={k === "ai" && ai?.on === false} onClick={() => setEngine(k)} className={`rounded-md px-3 py-1.5 text-start transition disabled:opacity-50 ${(k === "ai" ? useAi || (engine === "ai" && ai === null) : engine === "rules" || ai?.on === false) ? "bg-lapis text-white" : "text-ink-muted hover:text-ink"}`}>
            <span className="block font-medium">{l}</span>
            <span className="block text-[11px] opacity-80">{sub}</span>
          </button>
        ))}
      </div>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1500} placeholder="Describe your day in English, اردو or Roman Urdu…" className="rounded-lg bg-vellum text-base" dir="auto" />
      <div className="flex flex-wrap gap-1.5">
        {EXAMPLES.map(([l, ex]) => (
          <button key={l} type="button" onClick={() => setText(ex)} className="rounded-[3px] border border-rule bg-vellum px-2.5 py-1 text-xs text-ink-muted hover:border-gold hover:text-ink">
            {l}
          </button>
        ))}
      </div>
      <Button type="button" onClick={run} disabled={busy || text.trim().length < 3} className="w-full">
        {busy ? <Loader2 className="me-1 size-4 animate-spin" /> : <Sparkles className="me-1 size-4" />} Understand my day
      </Button>
      <p className="text-[11px] text-ink-muted">Only this text is sent (emails and phone numbers are removed). The AI only fills in times; the schedule maths is done on your device.</p>
      {res && (
        <div className="space-y-3 rounded-lg border border-gold bg-vellum p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span id="parsed-routine" /><Tag tone={res.data.confidence > 0.6 ? "good" : "warn"}>{Math.round(res.data.confidence * 100)}% confident</Tag>
            <Tag tone="gold">{res.fellBack ? "read by built-in rules" : `AI · ${res.provider.split(":")[1] ?? res.provider}`}</Tag>
          </div>
          {routines.length === 0 && <p className="text-sm text-ink-muted">No times found yet.</p>}
          {routines.map((r) => (
            <div key={r.id}>
              <p className="text-sm font-medium text-ink">
                {r.name} <span className="text-xs text-ink-muted">· {r.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" ")}</span>
              </p>
              <Timeline blocks={r.blocks} className="mt-1" />
              <p className="mt-1 text-xs text-ink-muted">{r.blocks.map((b) => `${BLOCK_META[b.type].label} ${String(Math.floor(b.start / 60)).padStart(2, "0")}:${String(b.start % 60).padStart(2, "0")}–${String(Math.floor(b.end / 60)).padStart(2, "0")}:${String(b.end % 60).padStart(2, "0")}`).join(" · ")}</p>
            </div>
          ))}
          {(res.data.notes?.length ?? 0) > 0 && (
            <ul className="list-disc space-y-0.5 ps-5 text-xs text-ink-muted">
              {res.data.notes!.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          {res.data.preferences?.readingPrefs?.length ? <p className="text-xs text-ink-muted">I also noted when you like to read the Quran. It will go in “Best time for you to read”.</p> : null}
          {res.data.questions.length > 0 && (
            <ul className="list-disc space-y-0.5 ps-5 text-xs text-gold-text">
              {res.data.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          )}
          {routines.length > 0 && (
            <Button type="button" className="w-full" onClick={() => { onAdd(routines, res.data.preferences); setRes(null); setText(""); toast.success(`Added ${routines.length} routine${routines.length > 1 ? "s" : ""} — check the times before continuing`); }}>
              Apply routines to these weekdays
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
