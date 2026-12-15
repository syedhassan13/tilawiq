"use client";
import { create } from "zustand";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "./supabase/client";
import { cloudHasData, pullFromCloud, pushToCloud } from "./sync";
import { useStore, type AppState } from "./store";

/**
 * Keeps the signed-in user's Supabase rows and the local (offline-first) store in step.
 *  - signed in + account has data  -> the account is pulled onto this device
 *  - signed in + no cloud data yet -> this device's plan is uploaded
 *  - after that every change to the synced slices is pushed (debounced), with retry when offline
 */
export type CloudStatus = "off" | "signed-out" | "syncing" | "synced" | "offline" | "error";

interface CloudState {
  status: CloudStatus;
  email: string | null;
  userId: string | null;
  lastSync: number | null;
  error: string | null;
}
export const useCloud = create<CloudState>(() => ({ status: "off", email: null, userId: null, lastSync: null, error: null }));
const patch = (p: Partial<CloudState>) => useCloud.setState(p);

const SYNCED_KEYS: (keyof AppState)[] = ["profile", "settings", "routines", "overrides", "plan", "logs", "earned", "reminders", "dateAssignments", "cameBack"];
const OWNER_KEY = "tilawiq-owner";
const DIRTY_KEY = "tilawiq-dirty";

let started = false;
let applying = false;
let pushing = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const ownerOf = () => localStorage.getItem(OWNER_KEY);
const isDirty = () => localStorage.getItem(DIRTY_KEY) === "1";

async function runPush(): Promise<void> {
  const sb = getSupabase();
  const { userId } = useCloud.getState();
  const s = useStore.getState();
  if (!sb || !userId || s.isDemo || !s.onboarded) return;
  if (pushing) {
    again = true;
    return;
  }
  pushing = true;
  patch({ status: "syncing", error: null });
  try {
    do {
      again = false;
      await pushToCloud(sb);
    } while (again);
    localStorage.removeItem(DIRTY_KEY);
    localStorage.setItem(OWNER_KEY, userId);
    patch({ status: "synced", lastSync: Date.now() });
  } catch (e) {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    patch({ status: offline ? "offline" : "error", error: (e as Error).message });
    clearTimeout(timer);
    timer = setTimeout(runPush, 20_000); // retry
  } finally {
    pushing = false;
  }
}

function schedulePush(delay = 2500) {
  const { userId } = useCloud.getState();
  const s = useStore.getState();
  if (!userId || s.isDemo || !s.onboarded) return;
  localStorage.setItem(DIRTY_KEY, "1");
  clearTimeout(timer);
  timer = setTimeout(runPush, delay);
}

async function adoptSession(session: Session | null): Promise<void> {
  if (useStore.getState().isDemo) return;
  const sb = getSupabase();
  if (!sb) return;
  if (!session) {
    patch({ status: "signed-out", email: null, userId: null });
    return;
  }
  const userId = session.user.id;
  if (useCloud.getState().userId === userId && useCloud.getState().status !== "signed-out") return; // token refresh
  patch({ status: "syncing", email: session.user.email ?? null, userId, error: null });
  try {
    const has = await cloudHasData(sb);
    const local = useStore.getState();
    const mine = ownerOf() === userId;
    const localHasOwnPlan = local.onboarded && !local.isDemo;
    if (has && mine && isDirty()) {
      await runPush(); // this device has unsynced edits of the same account
    } else if (has) {
      let usePull = true;
      if (!mine && localHasOwnPlan && typeof window !== "undefined") {
        usePull = window.confirm("Your account already has a saved plan.\n\nOK = load the saved plan onto this device.\nCancel = keep the plan on this device and replace the one on your account.");
      }
      if (usePull) {
        applying = true;
        try {
          await pullFromCloud(sb);
        } finally {
          applying = false;
        }
        localStorage.removeItem(DIRTY_KEY);
        localStorage.setItem(OWNER_KEY, userId);
        patch({ status: "synced", lastSync: Date.now() });
      } else {
        await runPush();
      }
    } else if (localHasOwnPlan) {
      await runPush(); // first sign-in: upload what this device already has
    } else {
      localStorage.setItem(OWNER_KEY, userId);
      patch({ status: "synced", lastSync: Date.now() });
    }
  } catch (e) {
    patch({ status: navigator.onLine ? "error" : "offline", error: (e as Error).message });
  }
}

/** Call once after the local store has hydrated. Safe to call repeatedly. */
export function initCloud(): void {
  const sb = getSupabase();
  if (!sb) {
    patch({ status: "off" });
    return;
  }
  if (started) return;
  started = true;
  patch({ status: "signed-out" });

  sb.auth.onAuthStateChange((event, session) => {
    // never await Supabase calls inside this callback (it holds an internal lock) - defer
    if (event === "SIGNED_OUT") setTimeout(() => adoptSession(null), 0);
    else if (event === "INITIAL_SESSION" || event === "SIGNED_IN") setTimeout(() => adoptSession(session), 0);
  });

  useStore.subscribe((s, prev) => {
    if (applying || !useStore.getState().hydrated) return;
    if (pushing && !s.isDemo && SYNCED_KEYS.some((k) => s[k] !== prev[k])) again = true;
    if (SYNCED_KEYS.some((k) => s[k] !== prev[k])) schedulePush();
  });

  window.addEventListener("online", () => isDirty() && schedulePush(500));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && isDirty()) {
      clearTimeout(timer);
      void runPush();
    }
  });
}

export async function syncNow(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  clearTimeout(timer);
  await runPush();
}

/** Uploads pending edits, signs out and wipes this device's copy (so the next person on a shared phone starts clean). */
export async function signOutCloud(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  if (isDirty()) await runPush();
  if (isDirty()) throw new Error("Your changes are still pending. Retry sync before signing out.");
  await sb.auth.signOut();
  localStorage.removeItem(OWNER_KEY);
  localStorage.removeItem(DIRTY_KEY);
  localStorage.removeItem("tilawiq-push-sub");
  useStore.getState().reset();
  patch({ status: "signed-out", email: null, userId: null, lastSync: null, error: null });
}
