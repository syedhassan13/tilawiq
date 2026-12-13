"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addDays } from "@/lib/engine";
import { addBusy, getToday } from "@/lib/actions";
import { Chip, Field, TextInput, TimeInput } from "./form";

const PRESETS = [
  ["Wedding / dinner", 19 * 60, 23 * 60 + 30],
  ["Travelling", 8 * 60, 20 * 60],
  ["Exam / deadline", 9 * 60, 18 * 60],
  ["Guests at home", 16 * 60, 22 * 60],
] as const;

export function BusyDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [which, setWhich] = useState<"today" | "tomorrow" | "pick">("tomorrow");
  const [date, setDate] = useState("");
  const [from, setFrom] = useState(19 * 60);
  const [to, setTo] = useState(23 * 60 + 30);
  const [note, setNote] = useState("Wedding");

  function submit() {
    const today = getToday();
    const d = which === "today" ? today : which === "tomorrow" ? addDays(today, 1) : date;
    if (!d) return toast.error("Pick a date");
    if (to <= from) return toast.error("End time must be after the start");
    addBusy(d, from, to, note);
    onOpenChange(false);
    toast.success("Got it — re-flowing your plan around that.");
    onDone();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] border-gold bg-vellum sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-ink">Life happens</DialogTitle>
          <DialogDescription>Tell Tilawiq when you&apos;re busy. It removes that time and re-flows the days that follow.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map(([n, f, t]) => (
              <Chip key={n} active={note === n} onClick={() => { setNote(n); setFrom(f); setTo(t); }}>{n}</Chip>
            ))}
          </div>
          <div className="flex gap-1.5">
            <Chip active={which === "today"} onClick={() => setWhich("today")}>Today</Chip>
            <Chip active={which === "tomorrow"} onClick={() => setWhich("tomorrow")}>Tomorrow</Chip>
            <Chip active={which === "pick"} onClick={() => setWhich("pick")}>Pick a date</Chip>
          </div>
          {which === "pick" && <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />}
          <div className="flex items-end gap-3">
            <Field label="From"><TimeInput value={from} onChange={setFrom} /></Field>
            <Field label="To"><TimeInput value={to} onChange={setTo} /></Field>
          </div>
          <Field label="Note"><TextInput value={note} onChange={(e) => setNote(e.target.value)} maxLength={40} /></Field>
          <Button className="w-full" size="lg" onClick={submit}>Re-flow my plan</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
