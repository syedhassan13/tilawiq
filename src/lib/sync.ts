"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mode, Routine } from "./engine";
import type { ProgressLog, StoredPlan } from "./app-types";
import { ayahIndex, ayahKey } from "./engine/quran";
import { getSupabase } from "./supabase/client";
import { syncServerReminders } from "./reminders";
import { getCore } from "./quran-client";
import { localISO, useStore } from "./store";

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

export function logChanges(known: string[], logs: ProgressLog[]) {
  const previous = new Set(known);
  const current = new Set(logs.map(l => l.id));
  return { additions: logs.filter(l => !previous.has(l.id)), removals: known.filter(id => !current.has(id)) };
}

// Write the entire schedule in one atomic profile update. Older normalized rows remain readable.

export async function pushToCloud(sb: SupabaseClient): Promise<void> {
  const { data: auth } = await sb.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Not signed in");
  const s = useStore.getState();
  if (s.isDemo) throw new Error("Demo cannot sync");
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

    settings: { scheduleV2: {plan:s.plan, routines:s.routines, overrides:s.overrides}, profile: s.profile, settings: s.settings, reminders: s.reminders, earned: s.earned, cameBack: s.cameBack, dateAssignments: s.dateAssignments, isDemo: s.isDemo },
    updated_at: new Date().toISOString(),
  }));

  // Never infer undo from a missing remote event. Only reconcile IDs previously seen locally.
  const { additions, removals } = logChanges(s.syncedLogs, s.logs);
  if (additions.length) {
    await must(sb.from("progress_logs").upsert(additions.map((l) => ({ user_id: uid, client_id: l.id, logged_at: l.at || new Date().toISOString(), from_ayah: ayahKey(meta, l.from), to_ayah: ayahKey(meta, l.to), minutes: l.minutes ? Math.round(l.minutes) : null, source: l.source })), { onConflict: "user_id,client_id" }));
  }
  for (let i = 0; i < removals.length; i += 50) await must(sb.from("progress_logs").delete().eq("user_id", uid).in("client_id", removals.slice(i, i + 50)));
  if (useStore.getState().syncedLogs === s.syncedLogs && !useStore.getState().isDemo)
    s.set({syncedLogs:s.logs.map(l=>l.id)});
  if (s.plan && s.reminders.enabled) {
    await syncServerReminders(sb,s.plan,meta,1,s.reminders.leadMin,s.logs);
  } else if (!s.reminders.enabled) {
    await must(sb.from("reminders").delete().eq("user_id",uid).eq("kind","session").is("sent_at",null));
  }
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
  const snapshot = cfg.scheduleV2 as Pick<ReturnType<typeof useStore.getState>, "plan"|"routines"|"overrides"> | undefined;
  if (snapshot?.plan && cfg.settings && cfg.profile) {
    const logs: ProgressLog[] = [];
    for(let offset=0; ; offset+=500) {
      const batch = await must(sb.from("progress_logs").select("*").eq("user_id",uid).order("logged_at").order("client_id").range(offset,offset+499));
      if (!batch) throw new Error("Failed to retrieve reading history");
      for (const l of batch) logs.push({id:l.client_id,at:l.logged_at,date:localISO(new Date(l.logged_at)),from:keyToIdx(l.from_ayah),to:keyToIdx(l.to_ayah),minutes:l.minutes ?? undefined,source:l.source});
      if(batch.length<500) break;
    }
    if (useStore.getState().isDemo) return false;
    type State = ReturnType<typeof useStore.getState>;
    useStore.getState().set({plan:snapshot.plan,routines:snapshot.routines,overrides:snapshot.overrides,
      profile:cfg.profile as State["profile"],settings:cfg.settings as State["settings"],reminders:cfg.reminders as State["reminders"],
      dateAssignments:cfg.dateAssignments as State["dateAssignments"], earned:cfg.earned as State["earned"],cameBack:!!cfg.cameBack,
      logs,syncedLogs:logs.map(l=>l.id),isDemo:false,onboarded:true,dayOffset:0});
    return true;
  }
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
  if (useStore.getState().isDemo) return false;
  useStore.getState().set({
    profile: cfg.profile as ReturnType<typeof useStore.getState>["profile"],
    settings,
    reminders: (cfg.reminders as ReturnType<typeof useStore.getState>["reminders"]) ?? { enabled: false, leadMin: 10 },
    earned: (cfg.earned as Record<string, string>) ?? {},
    cameBack: !!cfg.cameBack,
    dateAssignments: (cfg.dateAssignments as Record<string, string>) ?? {},
    routines: rs.map((r) => ({ id: r.client_id, name: r.name, color: r.color ?? "var(--lapis-soft)", days: r.days, blocks: [...r.routine_blocks].sort((a, b) => a.position - b.position).map((b, i) => ({ id: `${r.client_id}-${i}`, type: b.type, label: b.label ?? undefined, start: b.start_min, end: b.end_min })) })),
    overrides: ov.map((o) => ({ date: o.date, busyFrom: o.busy_from, busyTo: o.busy_to, note: o.note ?? undefined })),
    logs, syncedLogs:logs.map(l=>l.id),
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
  const profile = await must(sb.from("profiles").select("settings").eq("id",auth.user.id).maybeSingle());
  if (profile?.settings?.scheduleV2?.plan) return true;
  const { count, error } = await sb.from("ramadan_plans").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}
