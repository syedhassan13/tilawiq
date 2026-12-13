"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarDays, Cloud, LogOut, Minus, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Session } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Chip, Field, NativeSelect, TextInput } from "@/components/form";
import { Panel, SectionTitle } from "@/components/ui-kit";
import { useApp } from "@/lib/use-app";
import { useStore } from "@/lib/store";
import { CITIES, type PrayerName } from "@/lib/prayer";
import { addDays, type Granularity, type Mode } from "@/lib/engine";
import { loadDemo, rebuildPlan, signOutLocal } from "@/lib/actions";
import { buildICS, downloadText } from "@/lib/ics";
import { getSupabase } from "@/lib/supabase/client";
import { pullFromCloud, pushToCloud } from "@/lib/sync";
import { isIOS, isStandalone, showLocalNotification, subscribePush, syncServerReminders } from "@/lib/reminders";
import { useT } from "@/lib/i18n";

const PRAYERS: PrayerName[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export default function SettingsPage() {
  const app = useApp();
  const t = useT();
  const router = useRouter();
  const { profile, settings, plan, core } = app;
  const set = useStore((s) => s.set);
  const reminders = useStore((s) => s.reminders);
  const [dirty, setDirty] = useState(false);
  const sb = getSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const premiumFlag = process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true";

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  const upProfile = (p: Partial<typeof profile>, rebuild = false) => { set({ profile: { ...profile, ...p } }); if (rebuild) setDirty(true); };
  const upSettings = (p: Partial<typeof settings>, rebuild = true) => { set({ settings: { ...settings, ...p } }); if (rebuild) setDirty(true); };
  const upPrefs = (p: Partial<typeof settings.prefs>) => upSettings({ prefs: { ...settings.prefs, ...p } });

  function shiftStart(delta: number) {
    if (!plan) return;
    set({ settings: { ...settings, startDate: addDays(settings.startDate, delta) }, plan: { ...plan, days: plan.days.map((d) => ({ ...d, date: addDays(d.date, delta) })) } });
    setDirty(true);
    toast(`Day 1 moved to ${addDays(settings.startDate, delta)}`);
  }

  async function enableReminders() {
    try {
      const sub = await subscribePush();
      const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
      await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json", ...(data.session ? { authorization: `Bearer ${data.session.access_token}` } : {}) }, body: JSON.stringify({ subscription: sub }) });
      set({ reminders: { ...reminders, enabled: true } });
      localStorage.setItem("tilawiq-push-sub", JSON.stringify(sub));
      if (sb && plan && core && session) await syncServerReminders(sb, plan, core.meta, app.dayIdx, reminders.leadMin);
      toast.success("Reminders are on");
    } catch (e) {
      // in-app reminders still work when only the Notification permission is granted
      toast.error((e as Error).message);
      set({ reminders: { ...reminders, enabled: false } });
    }
  }

  async function testNotification() {
    const raw = localStorage.getItem("tilawiq-push-sub");
    if (raw) {
      const r = await fetch("/api/push/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: JSON.parse(raw) }) }).then((x) => x.json()).catch(() => null);
      if (r?.ok) return toast.success("Test push sent — check your notifications");
    }
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      await showLocalNotification("Tilawiq", "Reminders are on. Your next reading is waiting — bismillah.");
      return toast.success("Local test notification shown");
    }
    toast.error("Turn reminders on first (or use the calendar export).");
  }

  async function auth(mode: "in" | "up") {
    if (!sb) return;
    setBusy(true);
    try {
      const r = mode === "in" ? await sb.auth.signInWithPassword({ email, password: pw }) : await sb.auth.signUp({ email, password: pw });
      if (r.error) throw r.error;
      if (!r.data.session) { toast("Check your email to confirm your account, then sign in."); return; }
      const has = await pullFromCloud(sb).catch(() => false);
      if (!has) {
        if (email.toLowerCase() === "demo@tilawiq.app") loadDemo();
        if (useStore.getState().onboarded) await pushToCloud(sb);
      }
      toast.success(has ? "Signed in — your plan was restored" : "Signed in");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sync(dir: "up" | "down") {
    if (!sb) return;
    setBusy(true);
    try {
      if (dir === "up") await pushToCloud(sb);
      else if (!(await pullFromCloud(sb))) toast("No saved plan on your account yet");
      toast.success(dir === "up" ? "Saved to your account" : "Restored from your account");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!plan || !core) return null;

  return (
    <div className="rise space-y-3 pb-4">
      <header>
        <h1 className="font-display text-3xl text-cream">{t("settings")}</h1>
      </header>

      {dirty && (
        <Button className="pulse-gold h-12 w-full font-semibold" onClick={() => { rebuildPlan("Settings changed"); setDirty(false); toast.success("Plan rebuilt from today"); }}>
          <RefreshCw className="me-1 size-4" /> Apply changes to my plan
        </Button>
      )}

      <SectionTitle>You</SectionTitle>
      <Panel className="space-y-4">
        <Field label="Name"><TextInput value={profile.name} onChange={(e) => upProfile({ name: e.target.value })} maxLength={30} /></Field>
        <div>
          <p className="mb-1.5 text-sm font-medium text-cream">{t("language")}</p>
          <div className="flex gap-2">
            <Chip active={profile.uiLang === "en"} onClick={() => upProfile({ uiLang: "en" })}>English</Chip>
            <Chip active={profile.uiLang === "ur"} onClick={() => upProfile({ uiLang: "ur" })}><span className="urdu">اردو</span></Chip>
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-cream">Translation</p>
          <div className="flex gap-2">
            <Chip active={profile.transLang === "en"} onClick={() => upProfile({ transLang: "en" }, true)}>English (Saheeh Intl.)</Chip>
            <Chip active={profile.transLang === "ur"} onClick={() => upProfile({ transLang: "ur" }, true)}><span className="urdu">اردو</span> (Jalandhry)</Chip>
          </div>
        </div>
      </Panel>

      <SectionTitle>Prayer times</SectionTitle>
      <Panel className="space-y-4">
        <Field label="City"><NativeSelect value={profile.cityId} onChange={(v) => upProfile({ cityId: v }, true)} options={CITIES.map((c) => ({ value: c.id, label: `${c.name}, ${c.country}` }))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Method"><NativeSelect value={profile.method} onChange={(v) => upProfile({ method: v as typeof profile.method }, true)} options={["Karachi", "MuslimWorldLeague", "UmmAlQura", "Egyptian", "NorthAmerica", "Dubai"].map((m) => ({ value: m, label: m }))} /></Field>
          <Field label="Asr"><NativeSelect value={profile.madhab} onChange={(v) => upProfile({ madhab: v as "Hanafi" | "Shafi" }, true)} options={[{ value: "Hanafi", label: "Hanafi (later)" }, { value: "Shafi", label: "Shafi / Jumhur" }]} /></Field>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-cream">Match your local masjid (± minutes)</p>
          <div className="grid grid-cols-5 gap-1.5">
            {PRAYERS.map((p) => (
              <div key={p} className="rounded-lg border border-border bg-black/20 p-1.5 text-center">
                <p className="text-[10px] capitalize text-muted-foreground">{p}</p>
                <div className="flex items-center justify-center gap-1">
                  <button type="button" aria-label={`${p} minus`} className="text-gold" onClick={() => upProfile({ adjust: { ...profile.adjust, [p]: (profile.adjust[p] ?? 0) - 1 } }, true)}><Minus className="size-3" /></button>
                  <span className="w-5 text-sm text-cream">{profile.adjust[p] ?? 0}</span>
                  <button type="button" aria-label={`${p} plus`} className="text-gold" onClick={() => upProfile({ adjust: { ...profile.adjust, [p]: (profile.adjust[p] ?? 0) + 1 } }, true)}><Plus className="size-3" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <Field label="Ramadan Day 1" hint="After the moon is sighted, move it by a day.">
          <div className="flex items-center gap-2">
            <Button size="icon-sm" variant="outline" aria-label="One day earlier" onClick={() => shiftStart(-1)}><Minus className="size-4" /></Button>
            <TextInput readOnly value={settings.startDate} className="text-center" />
            <Button size="icon-sm" variant="outline" aria-label="One day later" onClick={() => shiftStart(1)}><Plus className="size-4" /></Button>
          </div>
        </Field>
      </Panel>

      <SectionTitle>Your reading plan</SectionTitle>
      <Panel className="space-y-4">
        <Field label="Goal"><NativeSelect value={settings.mode} onChange={(v) => upSettings({ mode: v as Mode })} options={[{ value: "recitation", label: "Recitation only" }, { value: "tarjuma", label: "With Tarjuma" }, { value: "tafsir", label: "Tarjuma + Tafseer" }]} /></Field>
        <Field label="Split days by"><NativeSelect value={settings.granularity} onChange={(v) => upSettings({ granularity: v as Granularity })} options={[{ value: "page", label: "Page" }, { value: "ruku", label: "Ruku (ع)" }]} /></Field>
        <Field label={`Share of free time for the Quran: ${Math.round(settings.prefs.share * 100)}%`}>
          <Slider value={[Math.round(settings.prefs.share * 100)]} min={20} max={80} step={5} onValueChange={(v) => upPrefs({ share: (Array.isArray(v) ? v[0] : v) / 100 })} aria-label="Share of free time" />
        </Field>
        <Field label={`Reading speed ×${settings.speed.toFixed(2)} (learns as you read)`}>
          <Slider value={[Math.round(settings.speed * 100)]} min={50} max={200} step={5} onValueChange={(v) => upSettings({ speed: (Array.isArray(v) ? v[0] : v) / 100 })} aria-label="Reading speed factor" />
        </Field>
        <Field label={`Buffer days kept free at the end: ${settings.bufferDays}`}>
          <Slider value={[settings.bufferDays]} min={0} max={4} step={1} onValueChange={(v) => upSettings({ bufferDays: Array.isArray(v) ? v[0] : v })} aria-label="Buffer days" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Min session: ${settings.prefs.minSession} min`}><Slider value={[settings.prefs.minSession]} min={5} max={30} step={5} onValueChange={(v) => upPrefs({ minSession: Array.isArray(v) ? v[0] : v })} aria-label="Minimum session" /></Field>
          <Field label={`Max session: ${settings.prefs.maxSession} min`}><Slider value={[settings.prefs.maxSession]} min={20} max={90} step={5} onValueChange={(v) => upPrefs({ maxSession: Array.isArray(v) ? v[0] : v })} aria-label="Maximum session" /></Field>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-cream">I pray Taraweeh (blocked after Isha)</span>
          <Switch checked={settings.prefs.taraweeh} onCheckedChange={(c) => upPrefs({ taraweeh: c })} aria-label="Taraweeh" />
        </div>
        <Link href="/routines"><Button variant="outline" className="w-full">Edit routines</Button></Link>
      </Panel>

      <SectionTitle>{t("reminders")}</SectionTitle>
      <Panel className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium text-cream"><Bell className="me-1 inline size-4 text-gold" /> Reading reminders</p>
            <p className="text-xs text-muted-foreground">Notified before each planned session.</p>
          </div>
          <Switch checked={reminders.enabled} onCheckedChange={(c) => (c ? enableReminders() : set({ reminders: { ...reminders, enabled: false } }))} aria-label="Reminders" />
        </div>
        <Field label={`Remind me ${reminders.leadMin} min before`}>
          <Slider value={[reminders.leadMin]} min={0} max={30} step={5} onValueChange={(v) => set({ reminders: { ...reminders, leadMin: Array.isArray(v) ? v[0] : v } })} aria-label="Reminder lead time" />
        </Field>
        {isIOS() && !isStandalone() && <p className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-2 text-xs text-amber-200">iPhone: push only works after you add Tilawiq to your Home Screen (Share → Add to Home Screen). The calendar export below always works.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={testNotification}>Send a test</Button>
          <Button variant="outline" onClick={() => { downloadText("tilawiq-ramadan.ics", buildICS({ plan, meta: core.meta, fromDay: Math.max(1, app.dayIdx), leadMin: reminders.leadMin })); toast.success("Open the file to add every session + alarm to your calendar"); }}>
            <CalendarDays className="me-1 size-4" /> {t("export_cal")}
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">The calendar file works on every phone (iOS included) and fires even when the app is closed.</p>
      </Panel>

      <SectionTitle>Account</SectionTitle>
      <Panel className="space-y-3">
        {!sb ? (
          <p className="text-sm text-muted-foreground"><Cloud className="me-1 inline size-4" /> Cloud sync is off on this deployment (no Supabase keys). Everything is saved on this device.</p>
        ) : session ? (
          <>
            <p className="text-sm text-cream">Signed in as <b>{session.user.email}</b></p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" disabled={busy} onClick={() => sync("up")}>Save to account</Button>
              <Button variant="outline" disabled={busy} onClick={() => sync("down")}>Restore</Button>
            </div>
            <Button variant="ghost" className="w-full text-muted-foreground" onClick={async () => { await sb.auth.signOut(); toast("Signed out"); }}><LogOut className="me-1 size-4" /> Sign out</Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Optional: sign in to keep your plan across devices and get server-sent reminders.</p>
            <TextInput type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <TextInput type="password" placeholder="Password (min 6)" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={busy || !email || pw.length < 6} onClick={() => auth("in")}>Sign in</Button>
              <Button variant="outline" disabled={busy || !email || pw.length < 6} onClick={() => auth("up")}>Create account</Button>
            </div>
          </>
        )}
      </Panel>

      <SectionTitle>Premium</SectionTitle>
      <Panel className="space-y-2">
        <p className="text-sm text-cream"><Sparkles className="me-1 inline size-4 text-gold" /> Ramadan Pass — a stronger AI model for chat re-planning, voice input and grounded reflections.</p>
        {premiumFlag ? (
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Tier: <b className="text-cream">{profile.tier}</b></span>
            <Switch checked={profile.tier === "premium"} onCheckedChange={(c) => upProfile({ tier: c ? "premium" : "free" })} aria-label="Premium tier (demo toggle)" />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Premium is behind a feature flag (<code>NEXT_PUBLIC_PREMIUM_ENABLED</code>) and is off here. The core planner stays free forever.</p>
        )}
      </Panel>

      <SectionTitle>Data</SectionTitle>
      <Panel className="space-y-2">
        <Button variant="outline" className="w-full" onClick={() => { loadDemo(); toast.success("Demo account loaded"); router.push("/today"); }}>Load the demo account</Button>
        <Button variant="outline" className="w-full text-red-300" onClick={() => { if (confirm("Delete all your plans and progress from this device?")) { signOutLocal(); router.push("/"); } }}><Trash2 className="me-1 size-4" /> Erase everything on this device</Button>
        <Link href="/credits" className="block pt-1 text-center text-xs text-gold underline underline-offset-2">Credits &amp; sources</Link>
      </Panel>
    </div>
  );
}
