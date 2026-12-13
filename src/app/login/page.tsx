"use client";
import Link from "next/link";
import { Wordmark } from "@/components/logo";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip, Field, TextInput } from "@/components/form";
import { Panel } from "@/components/ui-kit";
import { getSupabase } from "@/lib/supabase/client";
import { useCloud } from "@/lib/cloud";
import { useStore } from "@/lib/store";

type Mode = "in" | "up" | "forgot";

/** Phones often add invisible characters, capital letters or a trailing space; strip them so a valid address is not rejected. */
const cleanEmail = (v: string) => v.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF\s]/g, "").replace(/[\u060C,]+$/, "").toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function friendly(msg: string): string {
  if (/email/i.test(msg) && /(invalid|not valid|format)/i.test(msg)) return "That email address was not accepted. Check the spelling (for example name@gmail.com) and try again. If it is correct, try another email or contact support.";
  if (/invalid login/i.test(msg)) return "That email and password do not match. If you are new, choose “Create account”.";
  if (/already registered|already been registered/i.test(msg)) return "We could not create that account. If you already have one, sign in or use “Forgot your password?”.";
  if (/rate limit|too many/i.test(msg)) return "Too many attempts. Please wait a few minutes and try again.";
  if (/password/i.test(msg) && /(least|weak|short)/i.test(msg)) return "Choose a stronger password (at least 8 characters).";
  return msg;
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const sb = getSupabase();
  const status = useCloud((s) => s.status);
  const onboarded = useStore((s) => s.onboarded);
  const [mode, setMode] = useState<Mode>(params.get("mode") === "up" ? "up" : "in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  // once signed in (and any cloud pull has finished) leave the page
  useEffect(() => {
    if (status === "synced") router.replace(useStore.getState().onboarded ? "/today" : "/onboarding");
  }, [status, router]);

  if (!sb) {
    return (
      <Panel className="space-y-2 text-center">
        <p className="font-display text-xl text-ink">Accounts are not enabled here</p>
        <p className="text-sm text-ink-muted">This deployment runs fully on your device. Your plan is saved in this browser.</p>
        <Link href="/onboarding"><Button className="mt-2 w-full">Continue without an account</Button></Link>
      </Panel>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!sb) return;
    const addr = cleanEmail(email);
    if (!EMAIL_RE.test(addr)) {
      toast.error("That does not look like an email address. It should look like name@gmail.com.");
      return;
    }
    setBusy(true);
    try {
      const origin = window.location.origin;
      if (mode === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(addr, { redirectTo: `${origin}/auth/callback?next=/reset-password` });
        if (error) throw error;
        setSent("If that email has an account, a reset link is on its way.");
      } else if (mode === "up") {
        const { data, error } = await sb.auth.signUp({ email: addr, password: pw, options: { data: { name: name.trim() || undefined }, emailRedirectTo: `${origin}/auth/callback` } });
        if (error) throw error;
        if (!data.session) setSent("Almost there — we sent a confirmation link to your email. Open it on this device to finish.");
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: addr, password: pw });
        if (error) throw error;
      }
    } catch (err) {
      toast.error(friendly((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "up" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Welcome back";
  return (
    <div className="space-y-4">
      <div className="flex justify-center gap-2" role="tablist" aria-label="Account">
        <Chip active={mode === "in"} onClick={() => { setMode("in"); setSent(null); }}>Sign in</Chip>
        <Chip active={mode === "up"} onClick={() => { setMode("up"); setSent(null); }}>Create account</Chip>
      </div>
      <Panel className="space-y-4">
        <div>
          <h1 className="font-display text-2xl text-ink">{title}</h1>
          <p className="text-sm text-ink-muted">
            {mode === "up" ? "Your plan and progress are saved to your account and follow you across devices." : mode === "forgot" ? "We will email you a link to choose a new password." : "Sign in to pick up your plan on any device."}
          </p>
        </div>
        {sent ? (
          <p role="status" className="rounded-lg border border-gold bg-gold-wash p-3 text-sm text-ink">{sent}</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            {mode === "up" && <Field label="Your name"><TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" placeholder="e.g. Ayesha" /></Field>}
            <Field label="Email"><TextInput type="email" required autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="you@example.com" /></Field>
            {mode !== "forgot" && (
              <Field label="Password" hint={mode === "up" ? "At least 8 characters." : undefined}>
                <TextInput type="password" required minLength={mode === "up" ? 8 : 1} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} />
              </Field>
            )}
            <Button type="submit" size="lg" className="h-12 w-full font-semibold" disabled={busy || !email || (mode !== "forgot" && !pw)}>
              {busy && <Loader2 className="me-1 size-4 animate-spin" />}
              {mode === "up" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in"}
            </Button>
            {mode === "in" && <button type="button" className="block w-full text-center text-sm text-vermillion underline underline-offset-2" onClick={() => setMode("forgot")}>Forgot your password?</button>}
            {mode === "forgot" && <button type="button" className="block w-full text-center text-sm text-vermillion underline underline-offset-2" onClick={() => setMode("in")}>Back to sign in</button>}
          </form>
        )}
      </Panel>
      <p className="text-center text-xs text-ink-muted">
        {onboarded ? "Your current plan on this device will be saved to your account." : "No account? "}
        {!onboarded && <Link href="/onboarding" className="text-vermillion underline underline-offset-2">Continue without one</Link>}
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className=" flex min-h-dvh flex-col items-center px-5 pb-10 pt-8">
      <div className="tq-stagger w-full max-w-md space-y-6">
        <Link href="/" className="flex justify-center" aria-label="Tilawiq home">
          <Wordmark size={30} />
        </Link>
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
        <p className="text-center text-[11px] text-ink-muted">
          By continuing you agree to the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      </div>
    </div>
  );
}
