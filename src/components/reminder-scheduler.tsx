"use client";
import { useEffect } from "react";
import { useStore, nowMinutes } from "@/lib/store";
import { useApp } from "@/lib/use-app";
import { rangeLabel } from "@/lib/describe";
import { showLocalNotification } from "@/lib/reminders";

/** In-app reminders: while Tilawiq is open (or alive in the background) it notifies `leadMin` before each of today's unread sessions. */
export function ReminderScheduler() {
  const reminders = useStore((s) => s.reminders);
  const dayOffset = useStore((s) => s.dayOffset);
  const { core, today, done } = useApp();

  useEffect(() => {
    if (!reminders.enabled || !core || !today || !done || dayOffset !== 0) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const now = nowMinutes();
    today.sessions.forEach((s) => {
      if (s.from < 0 || done.slice(s.from, s.to + 1).every((x) => x)) return;
      const wait = (s.start - reminders.leadMin - now) * 60000;
      if (wait > 0 && wait < 86_400_000) timers.push(setTimeout(() => showLocalNotification("Tilawiq", `In ${reminders.leadMin} min: ${rangeLabel(core.meta, s.from, s.to)}`), wait));
    });
    return () => timers.forEach(clearTimeout);
  }, [reminders, core, today, done, dayOffset]);

  return null;
}
