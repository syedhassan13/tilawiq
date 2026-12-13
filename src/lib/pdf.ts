import type { Prefs, QuranMeta, Routine } from "./engine";
import type { StoredPlan } from "./app-types";
import { cityLabel, METHOD_LABEL } from "./prayer";
import { fmtClock, fmtDur } from "./describe";
import { fmtHours } from "./engine";
import { planRows, timesOf, timeRange, weekTimetable, WEEKDAY_LONG, type TimesCtx } from "./timetable";

const ascii = (s: string) => s.replace(/[→]/g, "to").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/·/g, "|");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateLabel = (iso: string) => `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`;

export interface PdfArgs {
  name?: string;
  times: TimesCtx;
  prefs: Prefs;
  routines: Routine[];
  dateAssignments?: Record<string, string>;
  plan: StoredPlan;
  meta: QuranMeta;
}

/** Builds the printable plan (week timetable, 30-day reading plan, Sehri/Iftar/prayer times) and downloads it. Runs entirely on the device. */
export async function downloadPlanPdf(a: PdfArgs): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 36;
  const LAPIS: [number, number, number] = [31, 59, 115];
  const GOLD: [number, number, number] = [184, 134, 47];
  const INK: [number, number, number] = [28, 27, 25];
  const MUTED: [number, number, number] = [94, 87, 75];
  const PARCH: [number, number, number] = [243, 235, 218];

  // ---- title block
  doc.setFillColor(...LAPIS);
  doc.rect(0, 0, W, 86, "F");
  doc.setFillColor(...GOLD);
  doc.rect(0, 86, W, 2, "F");
  doc.setTextColor(247, 239, 220);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("Tilawiq", M, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("My Ramadan Quran plan" + (a.name ? ` | ${ascii(a.name)}` : ""), M, 62);
  doc.setFontSize(9);
  doc.setTextColor(199, 208, 228);
  doc.text(ascii(`${cityLabel(a.times.city)} | ${METHOD_LABEL[a.times.method]} | ${a.times.madhab === "Hanafi" ? "Hanafi" : "Shafi'i"} Asr | Day 1: ${dateLabel(a.times.startDate)} ${a.times.startDate.slice(0, 4)}`), M, 77);

  doc.setTextColor(...INK);
  doc.setFontSize(10);
  const need = fmtHours(a.plan.requiredMin);
  const have = fmtHours(a.plan.capacityMin);
  doc.text(ascii(`Reading needed: ${need}. Time available: ${have}. Finishes on day ${a.plan.finishDay} of 30.`), M, 108);
  let y = 122;

  const head = { fillColor: LAPIS, textColor: [247, 239, 220] as [number, number, number], fontStyle: "bold" as const, fontSize: 9 };
  const base = { fontSize: 9, cellPadding: 4, textColor: INK, lineColor: [216, 201, 168] as [number, number, number], lineWidth: 0.4 };
  const section = (title: string) => {
    if (y > 740) {
      doc.addPage();
      y = M;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...LAPIS);
    doc.text(title, M, y);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(1);
    doc.line(M, y + 4, W - M, y + 4);
    y += 14;
  };
  const after = () => {
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 22;
  };

  // ---- 1. week
  section("My week, Monday to Sunday");
  const week = weekTimetable({ routines: a.routines, dateAssignments: a.dateAssignments, prefs: a.prefs, plan: a.plan, times: a.times });
  const weekBody: (string | { content: string; colSpan?: number; styles?: Record<string, unknown> })[][] = [];
  for (const d of week) {
    weekBody.push([{ content: ascii(`${WEEKDAY_LONG[d.weekday]}  |  ${d.routineName ? `Routine: ${d.routineName}` : "free day"}  |  Quran about ${fmtDur(d.quranMin)}`), colSpan: 3, styles: { fillColor: PARCH, fontStyle: "bold", textColor: LAPIS } }]);
    for (const i of d.items) {
      const quran = i.kind === "quran";
      const free = i.kind === "free";
      weekBody.push([
        { content: ascii(timeRange(i.start, i.end)), styles: quran ? { fillColor: [232, 211, 162], fontStyle: "bold" } : free ? { textColor: MUTED } : {} },
        { content: ascii(free ? "Free (extra Quran time)" : i.label + (quran && i.chosen ? " (your chosen time)" : "")), styles: quran ? { fillColor: [232, 211, 162], fontStyle: "bold" } : free ? { textColor: GOLD } : {} },
        { content: fmtDur(i.end - i.start), styles: quran ? { fillColor: [232, 211, 162] } : { textColor: MUTED } },
      ]);
    }
  }
  autoTable(doc, { startY: y, margin: { left: M, right: M }, head: [["Time", "What", "Length"]], body: weekBody as never, styles: base, headStyles: head, columnStyles: { 0: { cellWidth: 130 }, 2: { cellWidth: 70 } }, theme: "grid" });
  after();

  // ---- 2. 30-day plan
  doc.addPage();
  y = M;
  section("30-day reading plan");
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Day", "Date", "Read", "Pages", "Time", "Sittings"]],
    body: planRows(a.plan, a.meta).map((r) => [String(r.dayNo), dateLabel(r.date), ascii(r.reading + (r.para ? `\n${r.para}` : "")), r.pages, ascii(r.minutes), ascii(r.times)]),
    styles: base,
    headStyles: head,
    columnStyles: { 0: { cellWidth: 28 }, 1: { cellWidth: 44 }, 3: { cellWidth: 38 }, 4: { cellWidth: 60 }, 5: { cellWidth: 112 } },
    theme: "grid",
  });
  after();

  // ---- 3. times
  doc.addPage();
  y = M;
  section("Sehri, Iftar and prayer times");
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Day", "Date", "Sehri ends", "Sunrise", "Dhuhr", "Asr", "Iftar", "Isha"]],
    body: timesOf(a.times).map((t) => [String(t.dayNo), ascii(`${WEEKDAY_LONG[t.weekday].slice(0, 3)} ${dateLabel(t.date)}`), fmtClock(t.sehri), fmtClock(t.sunrise), fmtClock(t.dhuhr), fmtClock(t.asr), fmtClock(t.iftar), fmtClock(t.isha)]),
    styles: { ...base, fontSize: 8.5, cellPadding: 3 },
    headStyles: head,
    theme: "grid",
  });
  after();
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(ascii("Times are calculated from your city's position and may differ from your local mosque by a few minutes. Quran text and credits: tilawiq.vercel.app/credits"), M, Math.min(y, 810), { maxWidth: W - M * 2 });

  doc.save(`tilawiq-ramadan-plan.pdf`);
}
