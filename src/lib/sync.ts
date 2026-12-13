"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mode, Routine } from "./engine";
import type { ProgressLog, StoredPlan } from "./app-types";
import { ayahIndex, ayahKey } from "./engine/quran";
import { getSupabase } from "./supabase/client";
import { getCore } from "./quran-client";
import { useStore } from "./store";

const GOAL: Record<Mode, string> = { recitation: "recitation", tarjuma: "tarjuma", tafsir: "tafsir_concise" };
const GOAL_REV: Record<string, Mode> = { recitation: "recitation", tarjuma: "tarjuma", tafsir_concise: "tafsir", tafsir_detailed: "tafsir", hybrid: "tarjuma" };
const keyToIdx = (k: string) => {
  const [s, a] = k.split(":").map(Number);
  return ayahIndex(getCore().meta, s, a);
};

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

/** Whole-state, last-write-wins sync of the local state to the user's Supabase rows. */
export async function pushToCloud(sb: SupabaseClient): Promise<void> {
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Not signed in");
  const s = useStore.getState();
  const meta = getCore().meta;

  await must(sb.from("profiles").upsert({
    id: uid,
    display_name: s.profile.name || null,
    locale: s.profile.uiLang,
    city: s.profile.cityId,
    calc_method: s.profile.method,
    madhab: s.profile.madhab,
    mushaf: s.profile.mushaf === "madani" ? "madani15" : "indopak",
    translation_id: s.profile.transLang === "en" ? "en.sahih" : "ur.jalandhry",
    tafsir_id: s.profile.tafsirId,
    speed_factor: s.settings.speed,
    plan_tier: s.profile.tier,
    settings: { profile: s.profile, settings: s.settings, reminders: s.reminders, earned: s.earned, cameBack: s.cameBack, dateAssignments: s.dateAssignments, isDemo: s.isDemo },
    updated_at: new Date().toISOString(),
  }));

  // routines + blocks
  await must(sb.from("routines").delete().eq("user_id", uid));
  if (s.routines.length) {
    const rows = await must(sb.from("routines").insert(s.routines.map((r) => ({ user_id: uid, client_id: r.id, name: r.name, color: r.color, days: r.days }))).select("id,client_id"));
    const idOf = new Map((rows as { id: string; client_id: string }[]).map((r) => [r.client_id, r.id]));
    const blocks = s.routines.flatMap((r) => r.blocks.map((b, i) => ({ routine_id: idOf.get(r.id)!, type: b.type, label: b.label ?? null, start_min: b.start, end_min: b.end % 1440, position: i })));
    if (blocks.length) await must(sb.from("routine_blocks").insert(blocks));
  }

  await must(sb.from("day_overrides").delete().eq("user_id", uid));
  if (s.overrides.length) await must(sb.from("day_overrides").insert(s.overrides.map((o) => ({ user_id: uid, date: o.date, busy_from: o.busyFrom, busy_to: o.busyTo, note: o.note ?? null }))));

  // plan (only the live version is stored) + days
  await must(sb.from("ramadan_plans").delete().eq("user_id", uid));
  if (s.plan) {
    const [p] = (await must(
      sb.from("ramadan_plans").insert({ user_id: uid, start_date: s.settings.startDate, days: 30, goal_mode: GOAL[s.plan.mode], buffer_days: s.settings.bufferDays, version: s.plan.version, load: Number.isFinite(s.plan.load) ? s.plan.load : null, status: s.plan.status }).select("id"),
    )) as { id: string }[];
    const days = s.plan.days.map((d) => ({ plan_id: p.id, user_id: uid, day_no: d.dayNo, date: d.date, from_ayah: d.from >= 0 ? ayahKey(meta, d.from) : null, to_ayah: d.to >= 0 ? ayahKey(meta, d.to) : null, target_min: Math.round(d.targetMin), status: "pending", sessions: d.sessions }));
    await must(sb.from("plan_days").insert(days));
  }

  // progress logs: upsert by client_id, then drop rows that were undone locally (no destructive wipe of the table)
  const have = new Set((await must(sb.from("progress_logs").select("client_id").eq("user_id", uid)) as { client_id: string }[]).map((r) => r.client_id));
  if (s.logs.length) {
    await must(sb.from("progress_logs").upsert(s.logs.map((l) => ({ user_id: uid, client_id: l.id, logged_at: l.at || new Date().toISOString(), from_ayah: ayahKey(meta, l.from), to_ayah: ayahKey(meta, l.to), minutes: l.minutes ? Math.round(l.minutes) : null, source: l.source })), { onConflict: "user_id,client_id" }));
  }
  const keep = new Set(s.logs.map((l) => l.id));
  const stale = [...have].filter((id) => !keep.has(id));
  for (let i = 0; i < stale.length; i += 50) await must(sb.from("progress_logs").delete().eq("user_id", uid).in("client_id", stale.slice(i, i + 50)));
  const codes = Object.entries(s.earned);
  if (codes.length) await must(sb.from("achievements").upsert(codes.map(([code, d]) => ({ user_id: uid, code, earned_at: new Date(d).toISOString() })), { onConflict: "user_id,code" }));
}

/** Replaces local state with the cloud copy. Returns false when the account has no saved plan yet. */
export async function pullFromCloud(sb: SupabaseClient): Promise<boolean> {
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Not signed in");
  const prof = (await must(sb.from("profiles").select("settings,display_name").eq("id", uid).maybeSingle())) as { settings?: Record<string, unknown>; display_name?: string } | null;
  const cfg = (prof?.settings ?? {}) as Record<string, unknown>;
  const plans = (await must(sb.from("ramadan_plans").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(1))) as { id: string; version: number; load: number | null; status: string; goal_mode: string }[];
  if (!plans.length || !cfg.settings) return false;
  const days = (await must(sb.from("plan_days").select("*").eq("plan_id", plans[0].id).order("day_no"))) as { day_no: number; date: string; from_ayah: string | null; to_ayah: string | null; target_min: number; sessions: StoredPlan["days"][number]["sessions"] }[];
  const rs = (await must(sb.from("routines").select("client_id,name,color,days,routine_blocks(type,label,start_min,end_min,position)").eq("user_id", uid))) as unknown as { client_id: string; name: string; color: string; days: number[]; routine_blocks: { type: Routine["blocks"][number]["type"]; label: string | null; start_min: number; end_min: number; position: number }[] }[];
  const ov = (await must(sb.from("day_overrides").select("*").eq("user_id", uid))) as { date: string; busy_from: number; busy_to: number; note: string | null }[];
  const lg = (await must(sb.from("progress_logs").select("*").eq("user_id", uid))) as { client_id: string; logged_at: string; from_ayah: string; to_ayah: string; minutes: number | null; source: "app" | "mushaf" }[];
  const settings = cfg.settings as ReturnType<typeof useStore.getState>["settings"];
  const plan: StoredPlan = {
    version: plans[0].version, createdAt: new Date().toISOString(), mode: GOAL_REV[plans[0].goal_mode] ?? settings.mode, granularity: settings.granularity, speed: settings.speed,
    days: days.map((d) => {
      const from = d.from_ayah ? keyToIdx(d.from_ayah) : -1;
      const to = d.to_ayah ? keyToIdx(d.to_ayah) : -1;
      const sess = d.sessions ?? [];
      return { dayNo: d.day_no, date: d.date, isBuffer: d.day_no > 30 - settings.bufferDays, from, to, ayahCount: from >= 0 ? to - from + 1 : 0, targetMin: d.target_min, minutes: sess.reduce((a, x) => a + x.readingMin, 0), capacity: 0, overCapacity: false, sessions: sess };
    }),
    load: plans[0].load ?? 0, status: (plans[0].status as StoredPlan["status"]) ?? "comfortable", usedBufferDays: false, finishDay: Math.max(...days.filter((d) => d.from_ayah).map((d) => d.day_no), 1), requiredMin: 0, capacityMin: 0, explanation: [], history: [{ version: plans[0].version, at: new Date().toISOString(), reason: "Restored from your account" }],
  };
  const logs: ProgressLog[] = lg.map((l) => ({ id: l.client_id, at: l.logged_at, date: new Date(l.logged_at).toISOString().slice(0, 10), from: keyToIdx(l.from_ayah), to: keyToIdx(l.to_ayah), minutes: l.minutes ?? undefined, source: l.source }));
  useStore.getState().set({
    profile: cfg.profile as ReturnType<typeof useStore.getState>["profile"],
    settings,
    reminders: (cfg.reminders as ReturnType<typeof useStore.getState>["reminders"]) ?? { enabled: false, leadMin: 10 },
    earned: (cfg.earned as Record<string, string>) ?? {},
    cameBack: !!cfg.cameBack,
    dateAssignments: (cfg.dateAssignments as Record<string, string>) ?? {},
    routines: rs.map((r) => ({ id: r.client_id, name: r.name, color: r.color ?? "var(--lapis-soft)", days: r.days, blocks: [...r.routine_blocks].sort((a, b) => a.position - b.position).map((b, i) => ({ id: `${r.client_id}-${i}`, type: b.type, label: b.label ?? undefined, start: b.start_min, end: b.end_min })) })),
    overrides: ov.map((o) => ({ date: o.date, busyFrom: o.busy_from, busyTo: o.busy_to, note: o.note ?? undefined })),
    logs,
    plan,
    onboarded: true,
    isDemo: !!cfg.isDemo,
  });
  return true;
}

export { getSupabase };

/** True when the signed-in account already has a saved plan. */
export async function cloudHasData(sb: SupabaseClient): Promise<boolean> {
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return false;
  const { count, error } = await sb.from("ramadan_plans").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}
