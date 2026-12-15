"use client";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { juzOf, locate, ayahIndex, pageOf, pageRange } from "@/lib/engine/quran";
import { paraRuku, paraRukuRange, pageLabel, rangeLabel, rukusInPara, paraRukuLabel } from "@/lib/describe";
import { getDone, confirmPlanCredit, logRange } from "@/lib/actions";
import { useCore } from "@/lib/quran-client";
import { pagesIn } from "@/lib/engine/quran";
import { Chip, Field, NativeSelect, TextInput } from "./form";
import type { QuranMeta } from "@/lib/engine";

type Mode = "para" | "surah" | "page";

function firstUnread(done: Uint8Array) {
  const i = done.indexOf(0);
  return i < 0 ? 0 : i;
}

function AyahPicker({ meta, mode, value, onChange, isEnd }: { meta: QuranMeta; mode: Mode; value: number; onChange: (a: number) => void; isEnd: boolean }) {
  const loc = locate(meta, value);
  const juz = juzOf(meta, value);
  const ruku = paraRuku(meta, value);
  if (mode === "para") {
    return (
      <div className="flex gap-2">
        <NativeSelect ariaLabel="Para" className="h-10" value={String(juz)} onChange={(v) => { const [a, b] = paraRukuRange(meta, Number(v), 1); onChange(isEnd ? b : a); }} options={Array.from({ length: 30 }, (_, i) => ({ value: String(i + 1), label: `Para ${i + 1}` }))} />
        <NativeSelect ariaLabel="Ruku" className="h-10" value={String(ruku)} onChange={(v) => { const [a, b] = paraRukuRange(meta, juz, Number(v)); onChange(isEnd ? b : a); }} options={Array.from({ length: rukusInPara(meta, juz) }, (_, i) => ({ value: String(i + 1), label: `Ruku ${i + 1}` }))} />
      </div>
    );
  }
  if (mode === "surah") {
    const s = meta.suras[loc.surah - 1];
    return (
      <div className="flex gap-2">
        <NativeSelect ariaLabel="Surah" className="h-10 min-w-0 flex-1" value={String(loc.surah)} onChange={(v) => onChange(ayahIndex(meta, Number(v), isEnd ? meta.suras[Number(v) - 1].ayas : 1))} options={meta.suras.map((x) => ({ value: String(x.i), label: `${x.i}. ${x.tname}` }))} />
        <TextInput aria-label="Ayah" className="h-10 w-20" type="number" min={1} max={s.ayas} value={loc.ayah} onChange={(e) => onChange(ayahIndex(meta, loc.surah, Math.max(1, Math.min(s.ayas, Number(e.target.value) || 1))))} />
      </div>
    );
  }
  const page = pageOf(meta, value);
  return <TextInput aria-label="Madani page" className="h-10 w-32" type="number" min={1} max={604} value={page} onChange={(e) => { const p = Math.max(1, Math.min(604, Number(e.target.value) || 1)); const [a, b] = pageRange(meta, p); onChange(isEnd ? b : a); }} />;
}

export function MarkManualDialog({ open, onOpenChange, defaultFrom, defaultTo }: { open: boolean; onOpenChange: (o: boolean) => void; defaultFrom?: number; defaultTo?: number }) {
  const core = useCore();
  const [mode, setMode] = useState<Mode>("para");
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(0);

  useEffect(() => {
    if (!open || !core) return;
    const f = defaultFrom != null && defaultFrom >= 0 ? defaultFrom : firstUnread(getDone());
    const t = defaultTo != null && defaultTo >= f ? defaultTo : f;
    setFrom(f);
    setTo(t);
  }, [open, core, defaultFrom, defaultTo]);

  const meta = core?.meta;
  const info = useMemo(() => {
    if (!meta) return null;
    const a = Math.min(from, to);
    const b = Math.max(from, to);
    return { a, b, count: b - a + 1, label: rangeLabel(meta, a, b), pr: paraRukuLabel(meta, a, b), pg: pageLabel(meta, a, b) };
  }, [meta, from, to]);

  if (!meta || !info) return null;
  const save = () => {
    if (!confirmPlanCredit()) return;
      const r = logRange(info.a, info.b, "mushaf");
    toast.success(`Marked ${info.count} ayahs (${pagesIn(meta, info.a, info.b).toFixed(1)} pages) as read. JazakAllah khair!`);
    r.newBadges.forEach((b) => toast(`🏅 ${b.title}`, { description: b.desc }));
    if (r.caughtUp) toast.success("Comeback! You caught up.");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] border-gold bg-vellum sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-ink">I read in my Mushaf</DialogTitle>
          <DialogDescription>Tell us where you started and stopped. Para + Ruku works with any print.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-1.5">
            <Chip active={mode === "para"} onClick={() => setMode("para")}>Para + Ruku</Chip>
            <Chip active={mode === "surah"} onClick={() => setMode("surah")}>Surah + Ayah</Chip>
            <Chip active={mode === "page"} onClick={() => setMode("page")}>Madani page</Chip>
          </div>
          <Field label="From (start of)"><AyahPicker meta={meta} mode={mode} value={from} onChange={setFrom} isEnd={false} /></Field>
          <Field label="To (end of)"><AyahPicker meta={meta} mode={mode} value={to} onChange={setTo} isEnd /></Field>
          <div className="rounded-lg border border-border bg-vellum p-3 text-sm">
            <p className="font-medium text-ink">{info.label}</p>
            <p className="text-xs text-ink-muted">{info.pr} · Madani {info.pg} · {info.count} ayahs (~{pagesIn(meta, info.a, info.b).toFixed(1)} pages)</p>
          </div>
          <Button className="w-full" size="lg" onClick={save} disabled={info.count < 1}>Mark as read</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
