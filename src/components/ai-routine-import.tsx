"use client";
import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Routine } from "@/lib/engine";
import { parseHHMM } from "@/lib/engine";
import { DAY_KEYS, type RoutineParse } from "@/lib/ai/schema";
import { BLOCK_META, uid } from "@/lib/routines";
import { useStore } from "@/lib/store";
import { Pill } from "./ui-kit";
import { Timeline } from "./routine-editor";

const COLORS = ["#4A9C8C", "#C97B4A", "#B0658C", "#C9604A", "#8B7FD0", "#B5A04A"];
const EXAMPLES = [
  ["English", "I work 9 to 5 and have uni on Mon and Wed 10 to 2. I sleep 11pm to 4am."],
  ["Roman Urdu", "subah 9 se 5 office, raat ko 12 se 4 sona, taraweeh masjid mein"],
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

export function AiRoutineImport({ onAdd }: { onAdd: (routines: Routine[], prefs?: RoutineParse["preferences"]) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ data: RoutineParse; provider: string; fellBack: boolean } | null>(null);
  const tier = useStore((s) => s.profile.tier);

  async function run() {
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/ai/parse-routine", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, tier }) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Could not read that");
      setRes(j);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const routines = res ? toRoutines(res.data) : [];
  return (
    <div className="space-y-3">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1500} placeholder="Describe your day in English, اردو or Roman Urdu…" className="rounded-xl bg-black/20 text-base" dir="auto" />
      <div className="flex flex-wrap gap-1.5">
        {EXAMPLES.map(([l, ex]) => (
          <button key={l} type="button" onClick={() => setText(ex)} className="rounded-full border border-input px-2.5 py-1 text-xs text-muted-foreground hover:border-gold/60 hover:text-cream">
            {l}
          </button>
        ))}
      </div>
      <Button type="button" onClick={run} disabled={busy || text.trim().length < 3} className="w-full">
        {busy ? <Loader2 className="me-1 size-4 animate-spin" /> : <Sparkles className="me-1 size-4" />} Understand my day
      </Button>
      <p className="text-[11px] text-muted-foreground">Only this text is sent (emails and phone numbers are removed). The AI only fills in times — the schedule maths is done on your device.</p>
      {res && (
        <div className="space-y-3 rounded-xl border border-gold/30 bg-black/15 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={res.data.confidence > 0.6 ? "good" : "warn"}>{Math.round(res.data.confidence * 100)}% confident</Pill>
            <Pill tone="gold">{res.fellBack ? "read by built-in rules" : `AI · ${res.provider.split(":")[0]}`}</Pill>
          </div>
          {routines.length === 0 && <p className="text-sm text-muted-foreground">No times found yet.</p>}
          {routines.map((r) => (
            <div key={r.id}>
              <p className="text-sm font-medium text-cream">
                {r.name} <span className="text-xs text-muted-foreground">· {r.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" ")}</span>
              </p>
              <Timeline blocks={r.blocks} className="mt-1" />
              <p className="mt-1 text-xs text-muted-foreground">{r.blocks.map((b) => `${BLOCK_META[b.type].label} ${String(Math.floor(b.start / 60)).padStart(2, "0")}:${String(b.start % 60).padStart(2, "0")}–${String(Math.floor(b.end / 60)).padStart(2, "0")}:${String(b.end % 60).padStart(2, "0")}`).join(" · ")}</p>
            </div>
          ))}
          {res.data.questions.length > 0 && (
            <ul className="list-disc space-y-0.5 ps-5 text-xs text-amber-200">
              {res.data.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          )}
          {routines.length > 0 && (
            <Button type="button" className="w-full" onClick={() => { onAdd(routines, res.data.preferences); setRes(null); setText(""); toast.success(`Added ${routines.length} routine${routines.length > 1 ? "s" : ""} — check the times before continuing`); }}>
              Looks right — add {routines.length > 1 ? "these routines" : "this routine"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
