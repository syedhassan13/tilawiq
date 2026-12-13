"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Wordmark } from "@/components/logo";
import { Chip, Field, NativeSelect, TextInput } from "@/components/form";
import { AiRoutineImport } from "@/components/ai-routine-import";
import { RoutineEditor, Timeline } from "@/components/routine-editor";
import { LoadMeter, Panel, Pill } from "@/components/ui-kit";
import { DEFAULT_PREFS, SPEED_PRESETS, feasibilitySuggestions, speedFromPageSeconds, type Granularity, type Mode, type Routine } from "@/lib/engine";
import { pageRange } from "@/lib/engine/quran";
import { CITIES } from "@/lib/prayer";
import { DEFAULT_PROFILE, DEFAULT_RAMADAN_START, DEFAULT_SETTINGS } from "@/lib/store";
import { ROUTINE_TEMPLATES } from "@/lib/routines";
import { finishOnboarding } from "@/lib/actions";
import { buildPlan, daysFrom, remainingAtoms, type PlanContext } from "@/lib/planning";
import { fmtHours } from "@/lib/engine";
import { getCore, useTexts } from "@/lib/quran-client";
import { rangeLabel } from "@/lib/describe";

const MODES: { id: Mode; title: string; blurb: string; mult: string }[] = [
  { id: "recitation", title: "Recitation only", blurb: "Read the Arabic. The realistic choice for busy days.", mult: "≈ 25 h total" },
  { id: "tarjuma", title: "With Tarjuma", blurb: "Arabic plus translation, ayah by ayah.", mult: "≈ ×1.7 time" },
  { id: "tafsir", title: "Tarjuma + Tafseer", blurb: "Adds a concise tafsir. Needs lots of free time — we check.", mult: "≈ ×2.5 time" },
];
const STEPS = ["You", "Goal", "Pace", "Routine", "Review"];

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [cityId, setCityId] = useState("karachi");
  const [startDate, setStartDate] = useState(DEFAULT_RAMADAN_START);
  const [mode, setMode] = useState<Mode>("recitation");
  const [transLang, setTransLang] = useState<"en" | "ur">("en");
  const [uiLang, setUiLang] = useState<"en" | "ur">("en");
  const [granularity, setGranularity] = useState<Granularity>("page");
  const [mushaf, setMushaf] = useState<"madani" | "indopak">("madani");
  const [speed, setSpeed] = useState<number>(SPEED_PRESETS.medium);
  const [share, setShare] = useState(0.4);
  const [taraweeh, setTaraweeh] = useState(true);
  const [taraweehDur, setTaraweehDur] = useState(75);
  const [routines, setRoutines] = useState<Routine[]>(() => ["university", "weekend"].map((id) => ROUTINE_TEMPLATES.find((t) => t.id === id)!.build()));
  const [open, setOpen] = useState<string | null>(null);

  const addTemplate = (id: string) => setRoutines((r) => [...r, ROUTINE_TEMPLATES.find((t) => t.id === id)!.build()]);

  // ----- draft plan for the review step (runs the real engine in the browser)
  const draft = useMemo(() => {
    if (step < 4) return null;
    const core = getCore();
    const prefs = { ...DEFAULT_PREFS, share, taraweeh, taraweehDuration: taraweehDur };
    const ctx: PlanContext = {
      core,
      profile: { cityId, method: "Karachi", madhab: "Hanafi", adjust: {}, transLang },
      settings: { ...DEFAULT_SETTINGS, startDate, mode, granularity, speed, prefs },
      routines,
      dateAssignments: {},
      overrides: [],
    };
    const done = new Uint8Array(core.meta.total);
    const plan = buildPlan(ctx, done, 1, null, "draft");
    const sug = plan.status === "comfortable" ? [] : feasibilitySuggestions({ index: core.index, weights: core.weights, atoms: remainingAtoms(done), mode, lang: transLang, speed, days: daysFrom(ctx, 1), prefs, granularity });
    return { plan, sug, core };
  }, [step, cityId, startDate, mode, transLang, granularity, speed, share, taraweeh, taraweehDur, routines]);

  const uncovered = [0, 1, 2, 3, 4, 5, 6].filter((d) => !routines.some((r) => r.days.includes(d)));
  const canNext = step === 0 ? startDate.length === 10 : step === 3 ? routines.length > 0 : true;

  function create() {
    finishOnboarding({
      profile: { ...DEFAULT_PROFILE, name: name.trim(), cityId, uiLang, transLang, mushaf },
      settings: { startDate, mode, granularity, speed, bufferDays: 2, prefs: { ...DEFAULT_PREFS, share, taraweeh, taraweehDuration: taraweehDur } },
      routines,
    });
    router.push("/today");
  }

  return (
    <div className="arch-bg min-h-dvh px-4 pb-28 pt-5">
      <div className="mx-auto max-w-xl">
        <div className="mb-4 flex items-center justify-between">
          <Wordmark size={20} />
          <span className="text-xs text-muted-foreground">
            Step {step + 1} of {STEPS.length}
          </span>
        </div>
        <ol className="mb-5 flex gap-1.5" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={`h-1.5 rounded-full ${i <= step ? "bg-gold" : "bg-white/10"}`} />
              <p className={`mt-1 text-[11px] ${i === step ? "text-gold" : "text-muted-foreground"}`}>{s}</p>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <div className="rise space-y-4">
            <h1 className="font-display text-3xl text-cream">Let&apos;s plan your Khatm</h1>
            <p className="text-sm text-muted-foreground">Prayer times are calculated on your device (Karachi method, Hanafi Asr by default). Nothing here needs an account.</p>
            <Field label="Your first name (optional)">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ayesha" maxLength={30} autoComplete="given-name" />
            </Field>
            <Field label="City (for prayer times)">
              <NativeSelect value={cityId} onChange={setCityId} options={CITIES.map((c) => ({ value: c.id, label: `${c.name}, ${c.country}` }))} />
            </Field>
            <Field label="Ramadan Day 1" hint="Expected 8 Feb 2027 (UAE astronomers). Pakistan may start a day later — you can change this after the moon is sighted.">
              <TextInput type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium text-cream">App language</p>
              <div className="flex gap-2">
                <Chip active={uiLang === "en"} onClick={() => setUiLang("en")}>English</Chip>
                <Chip active={uiLang === "ur"} onClick={() => setUiLang("ur")}>
                  <span className="urdu">اردو</span>
                </Chip>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="rise space-y-4">
            <h1 className="font-display text-3xl text-cream">What is your goal?</h1>
            <div className="space-y-2.5">
              {MODES.map((m) => (
                <button key={m.id} type="button" onClick={() => setMode(m.id)} aria-pressed={mode === m.id} className={`w-full rounded-2xl border p-4 text-start transition ${mode === m.id ? "border-gold bg-gold/10" : "border-border bg-card/70 hover:border-gold/50"}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg text-cream">{m.title}</span>
                    <Pill tone={mode === m.id ? "gold" : "default"}>{m.mult}</Pill>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{m.blurb}</p>
                </button>
              ))}
            </div>
            {mode !== "recitation" && (
              <div>
                <p className="mb-1.5 text-sm font-medium text-cream">Translation language</p>
                <div className="flex gap-2">
                  <Chip active={transLang === "en"} onClick={() => setTransLang("en")}>English · Saheeh International</Chip>
                  <Chip active={transLang === "ur"} onClick={() => setTransLang("ur")}>
                    <span className="urdu">اردو</span> · Jalandhry
                  </Chip>
                </div>
              </div>
            )}
            <div>
              <p className="mb-1.5 text-sm font-medium text-cream">Split my days by</p>
              <div className="flex gap-2">
                <Chip active={granularity === "page"} onClick={() => setGranularity("page")}>Page</Chip>
                <Chip active={granularity === "ruku"} onClick={() => setGranularity("ruku")}>Ruku (ع)</Chip>
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-cream">My physical Mushaf</p>
              <div className="flex gap-2">
                <Chip active={mushaf === "madani"} onClick={() => setMushaf("madani")}>Madani (15-line)</Chip>
                <Chip active={mushaf === "indopak"} onClick={() => setMushaf("indopak")}>Indo-Pak (Para/Ruku)</Chip>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">You can mark progress by Para + Ruku — it works with any Mushaf, since page numbers differ between prints.</p>
            </div>
          </div>
        )}

        {step === 2 && <PaceStep speed={speed} setSpeed={setSpeed} share={share} setShare={setShare} taraweeh={taraweeh} setTaraweeh={setTaraweeh} taraweehDur={taraweehDur} setTaraweehDur={setTaraweehDur} />}

        {step === 3 && (
          <div className="rise space-y-4">
            <h1 className="font-display text-3xl text-cream">Your daily routine</h1>
            <p className="text-sm text-muted-foreground">Add every routine you live by. Tilawiq picks the right one for each weekday.</p>
            <Panel>
              <p className="mb-2 font-display text-lg text-cream">Describe it in your own words</p>
              <AiRoutineImport onAdd={(r) => setRoutines((x) => [...x, ...r])} />
            </Panel>
            <div className="flex flex-wrap gap-1.5">
              {ROUTINE_TEMPLATES.map((t) => (
                <Chip key={t.id} onClick={() => addTemplate(t.id)}>+ {t.name}</Chip>
              ))}
            </div>
            <div className="space-y-2.5">
              {routines.map((r) => (
                <Panel key={r.id} className="p-3">
                  <button type="button" className="flex w-full items-center justify-between text-start" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                    <span>
                      <span className="font-display text-lg text-cream">{r.name}</span>
                      <span className="ms-2 text-xs text-muted-foreground">{r.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" ")}</span>
                    </span>
                    <span className="text-xs text-gold">{open === r.id ? "Done" : "Edit"}</span>
                  </button>
                  {open === r.id ? (
                    <div className="mt-3">
                      <RoutineEditor routine={r} onChange={(nr) => setRoutines((x) => x.map((y) => (y.id === r.id ? nr : y)))} onDelete={() => setRoutines((x) => x.filter((y) => y.id !== r.id))} />
                    </div>
                  ) : (
                    <Timeline blocks={r.blocks} className="mt-2" />
                  )}
                </Panel>
              ))}
            </div>
            {uncovered.length > 0 && routines.length > 0 && <p className="text-xs text-amber-200">No routine on {uncovered.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")} — those days are treated as completely free (prayers and Sehri only).</p>}
          </div>
        )}

        {step === 4 && draft && (
          <div className="rise space-y-4">
            <h1 className="font-display text-3xl text-cream">Does it fit?</h1>
            <Panel>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Feasibility meter</span>
                <Pill tone={draft.plan.status === "comfortable" ? "good" : draft.plan.status === "tight" ? "warn" : "bad"}>
                  {draft.plan.status === "comfortable" ? "Comfortable" : draft.plan.status === "tight" ? "Tight" : "Doesn't fit"} · {Math.round(draft.plan.load * 100)}%
                </Pill>
              </div>
              <LoadMeter load={draft.plan.load} status={draft.plan.status} />
              <p className="mt-3 text-sm text-cream">
                You need <b className="text-gold">{fmtHours(draft.plan.requiredMin)}</b> of reading and have <b className="text-gold">{fmtHours(draft.plan.capacityMin)}</b> usable.
              </p>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {draft.plan.explanation.slice(1).map((e) => (
                  <li key={e}>• {e}</li>
                ))}
              </ul>
            </Panel>
            {draft.sug.length > 0 && (
              <Panel>
                <p className="mb-2 font-display text-lg text-cream">To make it fit</p>
                <ul className="space-y-2.5">
                  {draft.sug.map((s) => (
                    <li key={s.id} className="text-sm">
                      <p className="font-medium text-gold-soft">{s.title}</p>
                      <p className="text-muted-foreground">{s.detail}</p>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  {mode !== "recitation" && <Button size="sm" variant="outline" onClick={() => setMode(mode === "tafsir" ? "tarjuma" : "recitation")}>Switch to a lighter goal</Button>}
                  <Button size="sm" variant="outline" onClick={() => setShare(Math.min(0.8, share + 0.1))}>Give more free time (+10%)</Button>
                </div>
              </Panel>
            )}
            <Panel>
              <p className="mb-2 font-display text-lg text-cream">Your first days</p>
              <ul className="space-y-1.5 text-sm">
                {draft.plan.days.slice(0, 4).map((d) => (
                  <li key={d.dayNo} className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Day {d.dayNo}</span>
                    <span className="text-end text-cream">{rangeLabel(draft.core.meta, d.from, d.to)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">Finishes by day {draft.plan.finishDay} {draft.plan.usedBufferDays ? "(using your buffer days)" : "with 2 buffer days to spare"}.</p>
            </Panel>
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-[#052E25]/95 p-3 backdrop-blur mb-safe">
        <div className="mx-auto flex max-w-xl gap-3">
          {step > 0 && (
            <Button variant="outline" size="lg" className="h-12" onClick={() => setStep(step - 1)}>
              <ArrowLeft className="size-4" /> Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button size="lg" className="h-12 flex-1 font-semibold" disabled={!canNext} onClick={() => setStep(step + 1)}>
              Next <ArrowRight className="ms-1 size-4" />
            </Button>
          ) : (
            <Button size="lg" className="pulse-gold h-12 flex-1 font-semibold" onClick={create}>
              <Check className="me-1 size-4" /> Create my plan
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function PaceStep(p: { speed: number; setSpeed: (n: number) => void; share: number; setShare: (n: number) => void; taraweeh: boolean; setTaraweeh: (b: boolean) => void; taraweehDur: number; setTaraweehDur: (n: number) => void }) {
  const texts = useTexts(["arabic"]);
  const core = getCore();
  const [from, to] = pageRange(core.meta, 6);
  const [running, setRunning] = useState(false);
  const t0 = useRef(0);
  const [secs, setSecs] = useState<number | null>(null);
  const label = p.speed <= 0.8 ? "Fast reader" : p.speed >= 1.25 ? "Careful reader" : "Medium reader";
  return (
    <div className="rise space-y-4">
      <h1 className="font-display text-3xl text-cream">Your reading pace</h1>
      <div className="flex gap-2">
        {(["fast", "medium", "slow"] as const).map((k) => (
          <Chip key={k} active={Math.abs(p.speed - SPEED_PRESETS[k]) < 0.01} onClick={() => p.setSpeed(SPEED_PRESETS[k])} className="flex-1 justify-center">
            {k === "fast" ? "Fast (~1.8 min/page)" : k === "medium" ? "Medium (~2.5)" : "Careful (~3.5)"}
          </Chip>
        ))}
      </div>
      <Panel>
        <div className="mb-2 flex items-center gap-2 font-display text-lg text-cream">
          <Timer className="size-5 text-gold" /> Or time one page
        </div>
        {secs === null && !running && (
          <Button variant="outline" onClick={() => { t0.current = performance.now(); setRunning(true); }}>Start timer & show page</Button>
        )}
        {(running || secs !== null) && (
          <div className="paper arabic max-h-56 overflow-auto rounded-xl p-3 text-xl" lang="ar">
            {texts.arabic ? texts.arabic.slice(from, to + 1).join(" ﴿ ") : "…"}
          </div>
        )}
        {running && (
          <Button className="mt-3 w-full" onClick={() => { const s = (performance.now() - t0.current) / 1000; setSecs(s); setRunning(false); p.setSpeed(speedFromPageSeconds(s)); }}>
            I finished the page
          </Button>
        )}
        {secs !== null && (
          <p className="mt-2 text-sm text-cream">
            {Math.round(secs)} s for one page → speed factor <b className="text-gold">{p.speed.toFixed(2)}</b>
            <button type="button" className="ms-2 text-xs text-gold underline" onClick={() => setSecs(null)}>retry</button>
          </p>
        )}
      </Panel>
      <p className="text-sm text-muted-foreground">
        Current setting: <b className="text-cream">{label}</b> (×{p.speed.toFixed(2)}). Tilawiq keeps learning your real speed as you read.
      </p>
      <Panel>
        <Field label={`Share of my free time I can give to the Quran: ${Math.round(p.share * 100)}%`} hint="Free time also goes to meals, family and rest. 40% is realistic for most people.">
          <Slider value={[Math.round(p.share * 100)]} min={20} max={80} step={5} onValueChange={(v) => p.setShare((Array.isArray(v) ? v[0] : v) / 100)} aria-label="Share of free time" />
        </Field>
      </Panel>
      <Panel className="flex items-center justify-between gap-3">
        <div>
          <p className="font-medium text-cream">I pray Taraweeh</p>
          <p className="text-xs text-muted-foreground">It is blocked out after Isha.</p>
        </div>
        <Switch checked={p.taraweeh} onCheckedChange={p.setTaraweeh} aria-label="Taraweeh" />
      </Panel>
      {p.taraweeh && (
        <div className="flex gap-2">
          <Chip active={p.taraweehDur === 45} onClick={() => p.setTaraweehDur(45)}>8 rakat (~45 min)</Chip>
          <Chip active={p.taraweehDur === 75} onClick={() => p.setTaraweehDur(75)}>12–16 (~75 min)</Chip>
          <Chip active={p.taraweehDur === 100} onClick={() => p.setTaraweehDur(100)}>20 rakat (~100 min)</Chip>
        </div>
      )}
    </div>
  );
}
