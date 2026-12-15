"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarDays, Check, Cloud, CloudOff, Loader2, LogOut, Minus, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Chip, Field, NativeSelect, TextInput } from "@/components/form";
import { Panel, SectionTitle } from "@/components/ui-kit";
import { useApp } from "@/lib/use-app";
import { useStore } from "@/lib/store";
import { cityLabel, cityOf, METHODS, METHOD_LABEL, type CalcMethod, type PrayerName } from "@/lib/prayer";
import { LocationPicker } from "@/components/location-picker";
import { TimesButton } from "@/components/prayer-table";
import { useTimesCtx } from "@/lib/use-times";
import { addDays, type Granularity, type Mode } from "@/lib/engine";
import { loadDemo, rebuildPlan, signOutLocal } from "@/lib/actions";
import { buildICS, downloadText } from "@/lib/ics";
import { getSupabase } from "@/lib/supabase/client";
import { authHeaders } from "@/lib/supabase/auth-header";
import { signOutCloud, syncNow, useCloud } from "@/lib/cloud";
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
  const cloud = useCloud();
  const [busy, setBusy] = useState(false);
  const timesCtx = useTimesCtx();
  const premiumFlag = process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true";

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
      const response = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json", ...(data.session ? { authorization: `Bearer ${data.session.access_token}` } : {}) }, body: JSON.stringify({ subscription: sub }) });
      const result = await response.json();
      if (!response.ok || !result.ok || (data.session && !result.stored)) throw new Error("Could not register reminders. Please retry.");
      set({ reminders: { ...reminders, enabled: true } });
      localStorage.setItem("tilawiq-push-sub", JSON.stringify(sub));
      if (sb && plan && core && data.session) await syncServerReminders(sb, plan, core.meta, app.dayIdx, reminders.leadMin);
      toast.success(result.stored ? "Reminders are on" : "Local reminders are on while the app is open");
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

  async function doSyncNow() {
    setBusy(true);
    await syncNow();
    setBusy(false);
    if (useCloud.getState().status === "synced") toast.success("Saved to your account");
    else toast.error(useCloud.getState().error ?? "Could not sync — will retry");
  }

  async function deleteAccount() {
    if (!confirm("Delete your account? Your plan, routines, progress and reminders are erased from our servers and this device. This cannot be undone.")) return;
    setBusy(true);
    try {
      const r = await fetch("/api/account/delete", { method: "POST", headers: await authHeaders() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error ?? "Could not delete the account");
      localStorage.removeItem("tilawiq-dirty"); // nothing left to upload
      await signOutCloud();
      toast.success("Your account and data were deleted");
      router.push("/");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function doSignOut() {
    if (!confirm("Sign out? Your plan stays safe on your account, and this device's copy is cleared.")) return;
    setBusy(true);
    await signOutCloud();
    setBusy(false);
    router.push("/");
  }

  if (!plan || !core) return null;

  return (
    <div className="tq-stagger space-y-3 pb-4">
      <header>
        <h1 className="font-display text-[27px] leading-[1.1] text-ink">{t("settings")}</h1>
      </header>

      {dirty && (
        <Button className=" h-12 w-full font-semibold" onClick={() => { rebuildPlan("Settings changed"); setDirty(false); toast.success("Plan rebuilt from today"); }}>
          <RefreshCw className="me-1 size-4" /> Apply changes to my plan
        </Button>
      )}

      <SectionTitle>{profile.uiLang === "ur" ? "آپ" : "You"}</SectionTitle>
      <Panel className="space-y-4">
        <Field label={profile.uiLang === "ur" ? "نام" : "Name"}><TextInput value={profile.name} onChange={(e) => upProfile({ name: e.target.value })} maxLength={30} /></Field>
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">{t("language")}</p>
          <div className="flex gap-2">
            <Chip active={profile.uiLang === "en"} onClick={() => upProfile({ uiLang: "en" })}>English</Chip>
            <Chip active={profile.uiLang === "ur"} onClick={() => upProfile({ uiLang: "ur" })}><span className="urdu">اردو</span></Chip>
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-ink">{profile.uiLang === "ur" ? "ترجمہ" : "Translation"}</p>
          <div className="flex gap-2">
            <Chip active={profile.transLang === "en"} onClick={() => upProfile({ transLang: "en" }, true)}>English (Saheeh Intl.)</Chip>
            <Chip active={profile.transLang === "ur"} onClick={() => upProfile({ transLang: "ur" }, true)}><span className="urdu">اردو</span> (Jalandhry)</Chip>
          </div>
        </div>
      </Panel>

      <SectionTitle>{profile.uiLang === "ur" ? "???? ?? ?????" : "Prayer times"}</SectionTitle>
      <Panel className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-ink">{profile.uiLang === "ur" ? "?? ?? ???" : "Your city"}</p>
            <p className="text-[15px] text-ink">{cityLabel(cityOf(profile))}</p>
          </div>
          <TimesButton ctx={timesCtx} />
        </div>
        <LocationPicker value={cityOf(profile)} onChange={({ city, method, madhab }) => { upProfile({ cityId: city.id, city, method, madhab }, true); toast.success(`${city.name} selected. Method and Asr set for ${city.country}.`); }} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={profile.uiLang === "ur" ? "طریقہ" : "Method"}><NativeSelect value={profile.method} onChange={(v) => upProfile({ method: v as CalcMethod }, true)} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} /></Field>
          <Field label={profile.uiLang === "ur" ? "عصر" : "Asr"}><NativeSelect value={profile.madhab} onChange={(v) => upProfile({ madhab: v as "Hanafi" | "Shafi" }, true)} options={[{ value: "Hanafi", label: "Hanafi (later)" }, { value: "Shafi", label: "Shafi'i / standard" }]} /></Field>
        </div>
        <p className="text-xs text-ink-muted">See every prayer on the <Link href="/namaz" className="underline underline-offset-2">Namaz page</Link>.</p>
        <div>
          <p className="mb-1 text-sm font-medium text-ink">Match your local masjid (± minutes)</p>
          <div className="grid grid-cols-5 gap-1.5">
            {PRAYERS.map((p) => (
              <div key={p} className="rounded-lg border border-border bg-vellum p-1.5 text-center">
                <p className="text-[10px] capitalize text-ink-muted">{p}</p>
                <div className="flex items-center justify-center gap-1">
                  <button type="button" aria-label={`${p} minus`} className="text-gold-text" onClick={() => upProfile({ adjust: { ...profile.adjust, [p]: (profile.adjust[p] ?? 0) - 1 } }, true)}><Minus className="size-3" /></button>
                  <span className="w-5 text-sm text-ink">{profile.adjust[p] ?? 0}</span>
                  <button type="button" aria-label={`${p} plus`} className="text-gold-text" onClick={() => upProfile({ adjust: { ...profile.adjust, [p]: (profile.adjust[p] ?? 0) + 1 } }, true)}><Plus className="size-3" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <Field label={profile.uiLang === "ur" ? "رمضان کا پہلا دن" : "Ramadan Day 1"} hint="After the moon is sighted, move it by a day.">
          <div className="flex items-center gap-2">
            <Button size="icon-sm" variant="outline" aria-label="One day earlier" onClick={() => shiftStart(-1)}><Minus className="size-4" /></Button>
            <TextInput readOnly value={settings.startDate} className="text-center" />
            <Button size="icon-sm" variant="outline" aria-label="One day later" onClick={() => shiftStart(1)}><Plus className="size-4" /></Button>
          </div>
        </Field>
      </Panel>

      <SectionTitle>{profile.uiLang === "ur" ? "????? ?? ??????" : "Your reading plan"}</SectionTitle>
      <Panel className="space-y-4">
        <Field label={profile.uiLang === "ur" ? "ہدف" : "Goal"}><NativeSelect value={settings.mode} onChange={(v) => upSettings({ mode: v as Mode })} options={[{ value: "recitation", label: "Recitation only" }, { value: "tarjuma", label: "With Tarjuma" }, { value: "tafsir", label: "Tarjuma + Tafseer" }]} /></Field>
        <Field label={profile.uiLang === "ur" ? "تقسیم" : "Split days by"}><NativeSelect value={settings.granularity} onChange={(v) => upSettings({ granularity: v as Granularity })} options={[{ value: "page", label: "Page" }, { value: "ruku", label: "Ruku (ع)" }]} /></Field>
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
          <span className="text-sm text-ink">I pray Taraweeh (blocked after Isha)</span>
          <Switch checked={settings.prefs.taraweeh} onCheckedChange={(c) => upPrefs({ taraweeh: c })} aria-label="Taraweeh" />
        </div>
        <Link href="/routines"><Button variant="outline" className="w-full">Edit routines</Button></Link>
      </Panel>

      <SectionTitle>{t("reminders")}</SectionTitle>
      <Panel className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium text-ink"><Bell className="me-1 inline size-4 text-gold-text" /> Reading reminders</p>
            <p className="text-xs text-ink-muted">Notified before each planned session.</p>
          </div>
          <Switch disabled={app.isDemo} checked={reminders.enabled} onCheckedChange={(c) => (c ? enableReminders() : set({ reminders: { ...reminders, enabled: false } }))} aria-label="Reminders" />
        </div>
        <Field label={`Remind me ${reminders.leadMin} min before`}>
          <Slider value={[reminders.leadMin]} min={0} max={30} step={5} onValueChange={(v) => set({ reminders: { ...reminders, leadMin: Array.isArray(v) ? v[0] : v } })} aria-label="Reminder lead time" />
        </Field>
        {isIOS() && !isStandalone() && <p className="rounded-lg border border-gold bg-gold-wash p-2 text-xs text-gold-text">iPhone: push only works after you add Tilawiq to your Home Screen (Share → Add to Home Screen). The calendar export below always works.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={testNotification}>Send a test</Button>
          <Button variant="outline" className="px-2 text-[13px]" onClick={() => { downloadText("tilawiq-ramadan.ics", buildICS({ plan, meta: core.meta, fromDay: Math.max(1, app.dayIdx), leadMin: reminders.leadMin })); toast.success("Open the file to add every session + alarm to your calendar"); }}>
            <CalendarDays className="me-1 size-4 shrink-0" /> {t("export_cal")}
          </Button>
        </div>
        <p className="text-[11px] text-ink-muted">The calendar file works on every phone (iOS included) and fires even when the app is closed.</p>
      </Panel>

      <SectionTitle>{profile.uiLang === "ur" ? "اکاؤنٹ" : "Account"}</SectionTitle>
      <Panel className="space-y-3">
        {!sb ? (
          <p className="text-sm text-ink-muted"><Cloud className="me-1 inline size-4" /> Accounts are not enabled on this deployment. Everything is saved on this device.</p>
        ) : cloud.userId ? (
          <>
            <p className="text-sm text-ink">Signed in as <b>{cloud.email}</b></p>
            <p className="flex items-center gap-1.5 text-xs text-ink-muted" role="status">
              {cloud.status === "syncing" ? <><Loader2 className="size-3.5 animate-spin" /> Saving…</> : cloud.status === "synced" ? <><Check className="size-3.5 text-lapis" /> All changes saved{cloud.lastSync ? ` · ${new Date(cloud.lastSync).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}</> : <><CloudOff className="size-3.5 text-gold-text" /> {cloud.status === "offline" ? "Offline — will save when you are back online" : "Could not save — retrying"}</>}
            </p>
            {profile.tier === "free" && useStore.getState().isDemo && <p className="text-xs text-gold-text">Demo data is not saved to accounts.</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" disabled={busy} onClick={doSyncNow}>Save now</Button>
              <Button variant="outline" disabled={busy} onClick={doSignOut}><LogOut className="me-1 size-4" /> Sign out</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-muted">Create a free account to keep your plan across devices and never lose your progress.</p>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/login?mode=up"><Button className="w-full">Create account</Button></Link>
              <Link href="/login"><Button variant="outline" className="w-full">Sign in</Button></Link>
            </div>
          </>
        )}
      </Panel>

      <SectionTitle>{profile.uiLang === "ur" ? "پریمیم" : "Premium"}</SectionTitle>
      <Panel className="space-y-2">
        <p className="text-sm text-ink"><Sparkles className="me-1 inline size-4 text-gold-text" /> Ramadan Pass — a stronger AI model for chat re-planning, voice input and grounded reflections.</p>
        {premiumFlag ? (
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-muted">Tier: <b className="text-ink">{profile.tier}</b></span>
            <Switch checked={profile.tier === "premium"} onCheckedChange={(c) => upProfile({ tier: c ? "premium" : "free" })} aria-label="Premium tier (demo toggle)" />
          </div>
        ) : (
          <p className="text-xs text-ink-muted">Premium is behind a feature flag (<code>NEXT_PUBLIC_PREMIUM_ENABLED</code>) and is off here. The core planner stays free forever.</p>
        )}
      </Panel>

      <SectionTitle>{profile.uiLang === "ur" ? "معلومات" : "Data"}</SectionTitle>
      <Panel className="space-y-2">
        <Button variant="outline" className="w-full" onClick={() => { loadDemo(); toast.success("Demo account loaded"); router.push("/today"); }}>{profile.uiLang === "ur" ? "???? ?????? ??????" : "Load the demo account"}</Button>
        <Button variant="outline" className="w-full text-vermillion" onClick={() => { if (confirm("Delete all your plans and progress from this device?")) { signOutLocal(); router.push("/"); } }}><Trash2 className="me-1 size-4" /> Erase everything on this device</Button>
        {cloud.userId && (
          <Button variant="outline" className="w-full text-vermillion" disabled={busy} onClick={deleteAccount}>
            <Trash2 className="me-1 size-4" /> Delete my account and cloud data
          </Button>
        )}
        <Link href="/credits" className="block pt-1 text-center text-xs text-vermillion underline underline-offset-2">Credits &amp; sources</Link>
      </Panel>
    </div>
  );
}
