"use client";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, CalendarClock, Sparkles, WifiOff, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { supabaseConfigured } from "@/lib/supabase/client";
import { useCloud } from "@/lib/cloud";
import { loadDemo } from "@/lib/actions";
import { useT } from "@/lib/i18n";

export default function Landing() {
  const router = useRouter();
  const onboarded = useStore((s) => s.onboarded);
  const name = useStore((s) => s.profile.name);
  const t = useT();
  const signedIn = useCloud((c) => !!c.userId);
  const [busy, setBusy] = useState(false);

  const demo = () => {
    setBusy(true);
    loadDemo();
    router.push("/today");
  };

  return (
    <div className="arch-bg relative flex min-h-dvh flex-col items-center overflow-hidden px-5 pb-10 pt-8">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-gold/10 blur-3xl" />
      <div className="rise relative z-10 flex w-full max-w-md flex-1 flex-col items-center text-center">
        <Image src="/brand/logo.jpg" alt="Tilawiq — open Mushaf under a gold mihrab with a crescent moon" width={300} height={300} priority className="h-auto w-[68%] max-w-[280px] rounded-[2rem] shadow-[0_20px_60px_-15px_rgba(0,0,0,.7)] ring-1 ring-gold/30" />
        <h1 className="sr-only">Tilawiq</h1>
        <p className="font-display mt-6 text-2xl leading-snug text-cream">{t("tagline")}</p>
        <p className="mt-3 max-w-sm text-sm text-muted-foreground">
          An AI planner that fits a full Quran completion into your real Ramadan routine — and re-plans automatically whenever life gets in the way.
        </p>

        <div className="mt-7 flex w-full flex-col gap-3">
          {onboarded ? (
            <Link href="/today" className="block">
              <Button size="lg" className="pulse-gold h-12 w-full text-base font-semibold">
                {name ? `Continue, ${name.split(" ")[0]}` : "Continue"} <ArrowRight className="ms-1 size-4" />
              </Button>
            </Link>
          ) : null}
          <Button size="lg" variant={onboarded ? "outline" : "default"} className={onboarded ? "h-12 w-full text-base" : "pulse-gold h-12 w-full text-base font-semibold"} onClick={demo} disabled={busy}>
            <Sparkles className="me-1 size-4" /> {t("try_demo")}
          </Button>
          <Link href="/onboarding" className="block">
            <Button size="lg" variant="outline" className="h-12 w-full border-gold/50 text-base text-gold-soft hover:bg-gold/10">
              {onboarded ? "Start a new plan" : t("get_started")}
            </Button>
          </Link>
          {supabaseConfigured && !signedIn && (
            <Link href="/login" className="text-sm text-gold underline underline-offset-4">Already have an account? Sign in</Link>
          )}
          <p className="text-xs text-muted-foreground">The demo is a pre-loaded student on Day 12 who is a little behind — tap through the catch-up flow.</p>
        </div>

        <ul className="mt-8 grid w-full grid-cols-2 gap-2 text-left text-xs text-muted-foreground">
          {[
            [CalendarClock, "Plans around Sehri, prayers, class and work"],
            [Sparkles, "Re-plans when you miss a day — still done by day 30"],
            [WifiOff, "Works offline: Quran text is bundled"],
            [Languages, "English · اردو · Roman Urdu"],
          ].map(([Icon, text], i) => {
            const I = Icon as typeof Sparkles;
            return (
              <li key={i} className="flex items-start gap-2 rounded-xl border border-border bg-card/60 p-3">
                <I className="mt-0.5 size-4 shrink-0 text-gold" />
                <span>{text as string}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="relative z-10 mt-8 text-[11px] text-muted-foreground">
        Quran text: Tanzil Project · <Link href="/credits" className="underline underline-offset-2">Credits</Link>
      </p>
    </div>
  );
}
