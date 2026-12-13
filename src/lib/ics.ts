import type { QuranMeta } from "./engine/types";
import type { StoredPlan } from "./app-types";
import { juzOf, pageOf } from "./engine/quran";
import { paraRukuLabel, rangeLabel } from "./describe";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** RFC 5545 line folding at 75 octets (counted conservatively in UTF-16 units for ASCII-heavy content). */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > 74) {
      out.push(cur);
      cur = " " + ch;
      bytes = 1 + b;
    } else {
      cur += ch;
      bytes += b;
    }
  }
  out.push(cur);
  return out.join("\r\n");
}
const stamp = (iso: string, min: number) => {
  const m = Math.max(0, Math.min(1439, Math.round(min)));
  return `${iso.replace(/-/g, "")}T${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;
};
const utcNow = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");

/**
 * Calendar file with one event + alarm per planned reading session. Uses "floating" local times so the
 * alarm fires at the same wall-clock time on the phone, wherever it was exported.
 */
export function buildICS(args: { plan: StoredPlan; meta: QuranMeta; fromDay: number; leadMin: number }): string {
  const { plan, meta, fromDay, leadMin } = args;
  const lines: string[] = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tilawiq//Ramadan Quran Planner//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Tilawiq — Ramadan reading"];
  const now = utcNow();
  for (const d of plan.days) {
    if (d.dayNo < fromDay) continue;
    d.sessions.forEach((s, i) => {
      const a = s.from;
      const b = s.to;
      const desc = [
        `Day ${d.dayNo} of 30 · session ${i + 1}/${d.sessions.length}`,
        rangeLabel(meta, a, b),
        paraRukuLabel(meta, a, b),
        `Juz ${juzOf(meta, a)}${juzOf(meta, b) !== juzOf(meta, a) ? "–" + juzOf(meta, b) : ""} · Madani p. ${pageOf(meta, a)}–${pageOf(meta, b)}`,
        "Your Quran, Your Routine, Your Journey.",
      ].join("\n");
      lines.push(
        "BEGIN:VEVENT",
        `UID:tilawiq-d${d.dayNo}-s${i}-${s.start}@tilawiq.app`,
        `DTSTAMP:${now}`,
        `DTSTART:${stamp(d.date, s.start)}`,
        `DTEND:${stamp(d.date, s.end)}`,
        fold(`SUMMARY:${esc("Tilawiq · " + rangeLabel(meta, a, b))}`),
        fold(`DESCRIPTION:${esc(desc)}`),
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        fold(`DESCRIPTION:${esc("Time for your Quran reading: " + rangeLabel(meta, a, b))}`),
        `TRIGGER:-PT${leadMin}M`,
        "END:VALARM",
        "END:VEVENT",
      );
    });
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function downloadText(filename: string, text: string, mime = "text/calendar;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
