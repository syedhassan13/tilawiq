"use client";
import { assignWeekdays } from "@/lib/engine/calendar";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Wordmark } from "@/components/logo";
import { Star } from "@/components/ornaments";
import { Chip, Field, NativeSelect, TextInput } from "@/components/form";
import { AiRoutineImport, toReadingPrefs } from "@/components/ai-routine-import";
import { RoutineEditor, Timeline } from "@/components/routine-editor";
import { LoadMeter, Panel, Tag } from "@/components/ui-kit";
import { DEFAULT_PREFS, SPEED_PRESETS, feasibilitySuggestions, speedFromPageSeconds, type Granularity, type Mode, type Routine } from "@/lib/engine";
import { pageRange } from "@/lib/engine/quran";
import { CITIES, METHODS, METHOD_LABEL, cityLabel, type CalcMethod, type City, type MadhabId } from "@/lib/prayer";
import { LocationPicker } from "@/components/location-picker";
import { ReadingTimesEditor } from "@/components/reading-times";
import { WeekTimetable } from "@/components/week-timetable";
import { TimesButton } from "@/components/prayer-table";
import { downloadPlanPdf } from "@/lib/pdf";
import { weekTimetable, planRows, type TimesCtx } from "@/lib/timetable";
import { buildICS, downloadText } from "@/lib/ics";
import type { ReadingPref } from "@/lib/engine";
import { Download, CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_PROFILE, DEFAULT_RAMADAN_START, DEFAULT_SETTINGS } from "@/lib/store";
import { ROUTINE_TEMPLATES } from "@/lib/routines";
import { finishOnboarding } from "@/lib/actions";
import { buildPlan, daysFrom, remainingAtoms, type PlanContext } from "@/lib/planning";
import { fmtHours } from "@/lib/engine";
import { getCore, useTexts } from "@/lib/quran-client";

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
  const [city, setCity] = useState<City>(CITIES[0]);
  const [method, setMethod] = useState<CalcMethod>("Karachi");
  const [madhab, setMadhab] = useState<MadhabId>("Hanafi");
  const [readingPrefs, setReadingPrefs] = useState<ReadingPref[]>([]);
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

  const addTemplate = (id: string) => setRoutines((r) => assignWeekdays(r, [ROUTINE_TEMPLATES.find((t) => t.id === id)!.build()]));

  // ----- draft plan for the review step (runs the real engine in the browser)
  const draft = useMemo(() => {
    if (step < 4) return null;
    const core = getCore();
    const prefs = { ...DEFAULT_PREFS, share, taraweeh, taraweehDuration: taraweehDur, readingPrefs };
    const ctx: PlanContext = {
      core,
      profile: { cityId: city.id, city, method, madhab, adjust: {}, transLang },
      settings: { ...DEFAULT_SETTINGS, startDate, mode, granularity, speed, prefs },
      routines,
      dateAssignments: {},
      overrides: [],
    };
    const done = new Uint8Array(core.meta.total);
    const plan = buildPlan(ctx, done, 1, null, "draft");
    const sug = plan.status === "comfortable" ? [] : feasibilitySuggestions({ index: core.index, weights: core.weights, atoms: remainingAtoms(done), mode, lang: transLang, speed, days: daysFrom(ctx, 1), prefs, granularity });
    return { plan, sug, core, prefs };
  }, [step, city, method, madhab, startDate, mode, transLang, granularity, speed, share, taraweeh, taraweehDur, routines, readingPrefs]);
  const times: TimesCtx = useMemo(() => ({ city, method, madhab, startDate }), [city, method, madhab, startDate]);

  const uncovered = [0, 1, 2, 3, 4, 5, 6].filter((d) => !routines.some((r) => r.days.includes(d)));
  const canNext = step === 0 ? startDate.length === 10 : step === 3 ? routines.length > 0 : true;

  function create() {
    finishOnboarding({
      profile: { ...DEFAULT_PROFILE, name: name.trim(), cityId: city.id, city, method, madhab, uiLang, transLang, mushaf },
      settings: { startDate, mode, granularity, speed, bufferDays: 2, prefs: { ...DEFAULT_PREFS, share, taraweeh, taraweehDuration: taraweehDur, readingPrefs } },
      routines,
    });
    router.push("/today");
  }

  return (
    <div className=" min-h-dvh px-4 pb-28 pt-5">
      <div className="mx-auto max-w-xl">
        <div className="mb-4 flex items-center justify-between">
          <Wordmark size={20} />
          <span className="text-xs text-ink-muted">
            Step {step + 1} of {STEPS.length}
          </span>
        </div>
        <ol className="mb-5 flex gap-1.5" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 flex-col items-center gap-1" aria-current={i === step ? "step" : undefined}>
              {/* keyed by active state so only the newly active star pops; finished stars stay still */}
              <Star
                key={i === step ? `on-${i}` : `off-${i}`}
                size={26}
                fill={i === step ? "var(--lapis)" : i < step ? "var(--gold)" : "none"}
                stroke={i === step ? "var(--gold-line)" : i < step ? "var(--gold)" : "var(--locked)"}
                strokeWidth={i <= step ? 3 : 2.5}
                className={i === step ? "tq-pop" : undefined}
                style={i === step ? ({ "--d": "0s", animationDuration: ".6s" } as React.CSSProperties) : undefined}
              >
                <span className={`text-[10px] font-semibold leading-none ${i === step ? "text-on-lapis" : i < step ? "text-ink" : "text-ink-muted"}`}>{i + 1}</span>
              </Star>
              <p className={`text-[11px] ${i === step ? "font-semibold text-lapis" : "text-ink-muted"}`}>{s}</p>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <div className="tq-stagger space-y-4">
            <h1 className="font-display text-[27px] leading-[1.1] text-ink">Let&apos;s plan your Khatm</h1>
            <p className="text-sm text-ink-muted">Prayer times are worked out on your phone from your city. Nothing here needs an account.</p>
            <Field label="Your first name (optional)">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ayesha" maxLength={30} autoComplete="given-name" />
            </Field>
            <LocationPicker value={city} onChange={(p) => { setCity(p.city); setMethod(p.method); setMadhab(p.madhab); }} />
            <div className="rounded-lg border border-rule bg-vellum p-3">
              <p className="text-sm text-ink">
                <b>{cityLabel(city)}</b>
              </p>
              <div className="mt-2 grid grid-cols-1 gap-3">
                <div>
                  <p className="mb-1.5 text-sm font-medium text-ink">Asr prayer</p>
                  <div className="flex gap-2">
                    <Chip active={madhab === "Hanafi"} onClick={() => setMadhab("Hanafi")}>Hanafi (later Asr)</Chip>
                    <Chip active={madhab === "Shafi"} onClick={() => setMadhab("Shafi")}>Shafi&apos;i / standard</Chip>
                  </div>
                </div>
                <Field label="Calculation method" hint="Set for your country. Change it if your local masjid follows a different one.">
                  <NativeSelect value={method} onChange={(v) => setMethod(v as CalcMethod)} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
                </Field>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-ink-muted">
                <TimesButton ctx={times} />
                See Sehri, Iftar and all prayer times for the 30 days
              </div>
            </div>
            <Field label="Ramadan Day 1" hint="Expected 8 Feb 2027 (UAE astronomers). Pakistan may start a day later — you can change this after the moon is sighted.">
              <TextInput type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink">App language</p>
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
          <div className="tq-stagger space-y-4">
            <h1 className="font-display text-[27px] leading-[1.1] text-ink">What is your goal?</h1>
            <div className="space-y-2.5">
              {MODES.map((m) => (
                <button key={m.id} type="button" onClick={() => setMode(m.id)} aria-pressed={mode === m.id} className={`w-full rounded-lg border p-4 text-start transition ${mode === m.id ? "border-gold bg-gold-wash" : "border-border bg-vellum hover:border-gold"}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg text-ink">{m.title}</span>
                    <Tag tone={mode === m.id ? "gold" : "default"}>{m.mult}</Tag>
                  </div>
                  <p className="mt-1 text-sm text-ink-muted">{m.blurb}</p>
                </button>
              ))}
            </div>
            {mode !== "recitation" && (
              <div>
                <p className="mb-1.5 text-sm font-medium text-ink">Translation language</p>
                <div className="flex gap-2">
                  <Chip active={transLang === "en"} onClick={() => setTransLang("en")}>English · Saheeh International</Chip>
                  <Chip active={transLang === "ur"} onClick={() => setTransLang("ur")}>
                    <span className="urdu">اردو</span> · Jalandhry
                  </Chip>
                </div>
              </div>
            )}
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink">Split my days by</p>
              <div className="flex gap-2">
                <Chip active={granularity === "page"} onClick={() => setGranularity("page")}>Page</Chip>
                <Chip active={granularity === "ruku"} onClick={() => setGranularity("ruku")}>Ruku (ع)</Chip>
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink">My physical Mushaf</p>
              <div className="flex gap-2">
                <Chip active={mushaf === "madani"} onClick={() => setMushaf("madani")}>Madani (15-line)</Chip>
                <Chip active={mushaf === "indopak"} onClick={() => setMushaf("indopak")}>Indo-Pak (Para/Ruku)</Chip>
              </div>
              <p className="mt-1 text-xs text-ink-muted">You can mark progress by Para + Ruku — it works with any Mushaf, since page numbers differ between prints.</p>
            </div>
          </div>
        )}

        {step === 2 && <PaceStep speed={speed} setSpeed={setSpeed} share={share} setShare={setShare} taraweeh={taraweeh} setTaraweeh={setTaraweeh} taraweehDur={taraweehDur} setTaraweehDur={setTaraweehDur} />}

        {step === 3 && (
          <div className="tq-stagger space-y-4">
            <h1 className="font-display text-[27px] leading-[1.1] text-ink">Your daily routine</h1>
            <p className="text-sm text-ink-muted">Add every routine you live by. Tilawiq picks the right one for each weekday.</p>
            <Panel>
              <p className="mb-2 font-display text-lg text-ink">Describe it in your own words</p>
              <AiRoutineImport
                ctx={times}
                onAdd={(r, prefs) => {
                  setRoutines((x) => assignWeekdays(x, r));
                  if (prefs?.taraweeh) {
                    setTaraweeh(true);
                    if (prefs.taraweehRakat) setTaraweehDur(prefs.taraweehRakat <= 8 ? 45 : 75);
                  }
                  const rp = toReadingPrefs(prefs);
                  if (rp.length) setReadingPrefs((x) => [...x, ...rp].slice(0, 6));
                }}
              />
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
                      <span className="font-display text-lg text-ink">{r.name}</span>
                      <span className="ms-2 text-xs text-ink-muted">{r.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" ")}</span>
                    </span>
                    <span className="text-xs text-gold-text">{open === r.id ? "Done" : "Edit"}</span>
                  </button>
                  {open === r.id ? (
                    <div className="mt-3">
                      <RoutineEditor routine={r} times={times} onChange={(nr) => setRoutines((x) => assignWeekdays(x, [nr]))} onDelete={() => setRoutines((x) => x.filter((y) => y.id !== r.id))} />
                    </div>
                  ) : (
                    <Timeline blocks={r.blocks} className="mt-2" />
                  )}
                </Panel>
              ))}
            </div>
            <Panel>
              <p className="mb-2 font-display text-lg text-ink">Best time for you to read</p>
              <ReadingTimesEditor value={readingPrefs} onChange={setReadingPrefs} prefs={{ ...DEFAULT_PREFS, taraweeh, taraweehDuration: taraweehDur }} times={times} />
            </Panel>
            {uncovered.length > 0 && routines.length > 0 && <p className="text-xs text-gold-text">No routine on {uncovered.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")} — those days are treated as completely free (prayers and Sehri only).</p>}
          </div>
        )}

        {step === 4 && draft && (
          <ReviewStep draft={draft} times={times} routines={routines} name={name} mode={mode} setMode={setMode} share={share} setShare={setShare} onEdit={() => setStep(3)} />
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gold-line bg-vellum p-3 mb-safe">
        <div className="mx-auto flex max-w-[480px] gap-3">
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
            <Button size="lg" className="h-12 flex-1 font-semibold" onClick={create}>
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
    <div className="tq-stagger space-y-4">
      <h1 className="font-display text-[27px] leading-[1.1] text-ink">Your reading pace</h1>
      <div className="flex gap-2">
        {(["fast", "medium", "slow"] as const).map((k) => (
          <Chip key={k} active={Math.abs(p.speed - SPEED_PRESETS[k]) < 0.01} onClick={() => p.setSpeed(SPEED_PRESETS[k])} className="flex-1 justify-center">
            {k === "fast" ? "Fast (~1.8 min/page)" : k === "medium" ? "Medium (~2.5)" : "Careful (~3.5)"}
          </Chip>
        ))}
      </div>
      <Panel>
        <div className="mb-2 flex items-center gap-2 font-display text-lg text-ink">
          <Timer className="size-5 text-gold-text" /> Or time one page
        </div>
        {secs === null && !running && (
          <Button variant="outline" onClick={() => { t0.current = performance.now(); setRunning(true); }}>Start timer & show page</Button>
        )}
        {(running || secs !== null) && (
          <div className="paper arabic max-h-56 overflow-auto rounded-lg p-3 text-xl" lang="ar">
            {texts.arabic ? texts.arabic.slice(from, to + 1).join(" ﴿ ") : "…"}
          </div>
        )}
        {running && (
          <Button className="mt-3 w-full" onClick={() => { const s = (performance.now() - t0.current) / 1000; setSecs(s); setRunning(false); p.setSpeed(speedFromPageSeconds(s)); }}>
            I finished the page
          </Button>
        )}
        {secs !== null && (
          <p className="mt-2 text-sm text-ink">
            {Math.round(secs)} s for one page → speed factor <b className="text-gold-text">{p.speed.toFixed(2)}</b>
            <button type="button" className="ms-2 text-xs text-gold-text underline" onClick={() => setSecs(null)}>retry</button>
          </p>
        )}
      </Panel>
      <p className="text-sm text-ink-muted">
        Current setting: <b className="text-ink">{label}</b> (×{p.speed.toFixed(2)}). Tilawiq keeps learning your real speed as you read.
      </p>
      <Panel>
        <Field label={`Share of my free time I can give to the Quran: ${Math.round(p.share * 100)}%`} hint="Free time also goes to meals, family and rest. 40% is realistic for most people.">
          <Slider value={[Math.round(p.share * 100)]} min={20} max={80} step={5} onValueChange={(v) => p.setShare((Array.isArray(v) ? v[0] : v) / 100)} aria-label="Share of free time" />
        </Field>
      </Panel>
      <Panel className="flex items-center justify-between gap-3">
        <div>
          <p className="font-medium text-ink">I pray Taraweeh</p>
          <p className="text-xs text-ink-muted">It is blocked out after Isha.</p>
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

type Draft = { plan: ReturnType<typeof buildPlan>; sug: ReturnType<typeof feasibilitySuggestions>; core: ReturnType<typeof getCore>; prefs: typeof DEFAULT_PREFS };

/** Last step: feasibility, the Monday-Sunday timetable, every day of the plan, and export. */
function ReviewStep({ draft, times, routines, name, mode, setMode, share, setShare, onEdit }: { draft: Draft; times: TimesCtx; routines: Routine[]; name: string; mode: Mode; setMode: (m: Mode) => void; share: number; setShare: (n: number) => void; onEdit: () => void }) {
  const [busy, setBusy] = useState(false);
  const week = useMemo(() => weekTimetable({ routines, prefs: draft.prefs, plan: draft.plan, times }), [routines, draft, times]);
  const rows = useMemo(() => planRows(draft.plan, draft.core.meta), [draft]);
  const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  async function pdf() {
    setBusy(true);
    try {
      await downloadPlanPdf({ name: name.trim() || undefined, times, prefs: draft.prefs, routines, plan: draft.plan, meta: draft.core.meta });
      toast.success("PDF saved to your downloads");
    } catch {
      toast.error("Could not make the PDF. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tq-stagger space-y-4">
      <h1 className="font-display text-[27px] leading-[1.1] text-ink">Review your plan</h1>
      <p className="text-sm text-ink-muted">Look through your week and all 30 days. Not happy with a time? Go back and edit your routine. Nothing is saved until you tap Create.</p>

      <Panel>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm text-ink-muted">Does it fit?</span>
          <Tag tone={draft.plan.status === "comfortable" ? "good" : draft.plan.status === "tight" ? "warn" : "bad"}>
            {draft.plan.status === "comfortable" ? "Comfortable" : draft.plan.status === "tight" ? "Tight" : "Doesn't fit"} · {Math.round(draft.plan.load * 100)}%
          </Tag>
        </div>
        <LoadMeter load={draft.plan.load} status={draft.plan.status} />
        <p className="mt-3 text-sm text-ink">
          You need <b className="text-gold-text">{fmtHours(draft.plan.requiredMin)}</b> of reading and have <b className="text-gold-text">{fmtHours(draft.plan.capacityMin)}</b> usable.
        </p>
        <ul className="mt-2 space-y-1 text-xs text-ink-muted">
          {draft.plan.explanation.slice(1).map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
      </Panel>

      {draft.sug.length > 0 && (
        <Panel>
          <p className="mb-2 font-display text-lg text-ink">To make it fit</p>
          <ul className="space-y-2.5">
            {draft.sug.map((s) => (
              <li key={s.id} className="text-sm">
                <p className="font-medium text-gold-text">{s.title}</p>
                <p className="text-ink-muted">{s.detail}</p>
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
        <div className="mb-1 flex items-start justify-between gap-2">
          <div>
            <p className="font-display text-lg text-ink">Your week</p>
            <p className="text-xs text-ink-muted">Where Tilawiq put your Quran time, around your routine and prayers.</p>
          </div>
          <Button size="sm" variant="outline" onClick={onEdit}>Edit routine</Button>
        </div>
        <WeekTimetable days={week} onEdit={onEdit} />
      </Panel>

      <Panel>
        <p className="font-display text-lg text-ink">All 30 days</p>
        <ul className="ruled mt-1">
          {rows.map((r) => (
            <li key={r.dayNo} className="flex gap-3 py-2.5">
              <div className="w-11 shrink-0 text-center">
                <div className="font-display text-xl font-semibold leading-none text-ink">{r.dayNo}</div>
                <div className="mt-0.5 text-[10px] text-ink-muted">{DAY[new Date(`${r.date}T12:00:00Z`).getUTCDay()]}</div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold leading-snug text-ink">{r.reading}</p>
                {r.buffer ? (
                  <p className="text-xs text-ink-muted">Spare day kept free for life to happen</p>
                ) : (
                  <p className="text-xs text-ink-muted">
                    {r.para} · {r.pages} pages · {r.minutes}
                  </p>
                )}
                {r.times && <p className="mt-0.5 whitespace-pre-line text-xs tabular-nums text-lapis">{r.times}</p>}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-muted">Finishes by day {draft.plan.finishDay} {draft.plan.usedBufferDays ? "(using your spare days)" : "with 2 spare days to keep you safe"}.</p>
      </Panel>

      <Panel className="space-y-3">
        <p className="font-display text-lg text-ink">Take it with you</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12" onClick={pdf} disabled={busy}>
            <Download className="me-1 size-4" /> {busy ? "Making PDF…" : "Download PDF"}
          </Button>
          <Button variant="outline" className="h-12" onClick={() => { downloadText("tilawiq-ramadan.ics", buildICS({ plan: draft.plan, meta: draft.core.meta, fromDay: 1, leadMin: 10 })); toast.success("Calendar file saved. Open it to add every sitting with an alarm."); }}>
            <CalendarPlus className="me-1 size-4" /> Add to calendar
          </Button>
        </div>
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <TimesButton ctx={times} />
          Sehri, Iftar and prayer times for all 30 days
        </div>
      </Panel>
    </div>
  );
}
