"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { MihrabArch, Star, TopBar } from "@/components/ornaments";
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
    <div className="app-shell relative items-center overflow-hidden px-7 pb-6 pt-9">
      <TopBar />
      <div className="rise flex w-full flex-1 flex-col items-center text-center">
        <MihrabArch>
          <div lang="ar" dir="rtl" className="amiri text-[26px] leading-[1.2] text-gold-bright">تِلَاوَة</div>
          <div className="font-display text-[44px] font-semibold leading-[1.1] tracking-[0.5px] text-on-lapis">Tilawiq</div>
          <div className="eyebrow mt-1.5 text-on-lapis-muted">Ramadan khatm planner</div>
        </MihrabArch>
        <h1 className="sr-only">Tilawiq</h1>
        <p className="font-display mt-[26px] text-[27px] leading-[1.18] text-ink">{t("tagline")}</p>
        <p className="mt-3 max-w-[320px] text-[15px] leading-normal text-ink-muted">
          An AI planner that fits a full Quran completion into your real Ramadan routine — and re-plans automatically whenever life gets in the way.
        </p>

        <div className="mt-6 flex w-full flex-col gap-2.5">
          {onboarded && (
            <Link href="/today" className="block !no-underline">
              <Button size="lg" className="h-[52px] w-full text-base">
                {name ? `Continue, ${name.split(" ")[0]}` : "Continue"} <ArrowRight className="size-4 rtl:rotate-180" />
              </Button>
            </Link>
          )}
          <Button size="lg" variant={onboarded ? "outline" : "default"} className="h-[52px] w-full text-base" onClick={demo} disabled={busy}>
            {!onboarded && <Star size={16} fill="var(--gold-bright)" stroke="var(--gold-bright)" strokeWidth={0} />} {t("try_demo")}
          </Button>
          <Link href="/onboarding" className="block !no-underline">
            <Button size="lg" variant="outline" className="h-[52px] w-full text-base">
              {onboarded ? "Start a new plan" : t("get_started")}
            </Button>
          </Link>
        </div>
        {supabaseConfigured && !signedIn && (
          <Link href="/login" className="mt-3.5 text-sm font-medium">Already have an account? Sign in</Link>
        )}
        <p className="mt-3 max-w-[320px] text-xs text-ink-muted">The demo is a pre-loaded student on Day 12 who is a little behind — tap through the catch-up flow.</p>

        <div className="mt-auto flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 pt-8 text-xs text-ink-muted">
          <span>English</span>
          <span aria-hidden="true" className="text-gold">✦</span>
          <span lang="ur" className="amiri text-sm">اردو</span>
          <span aria-hidden="true" className="text-gold">✦</span>
          <span>Roman Urdu</span>
          <span aria-hidden="true" className="text-gold">✦</span>
          <span>Works offline</span>
        </div>
        <p className="mt-3 text-[11px] text-ink-muted">
          Quran text: Tanzil Project · <Link href="/credits" className="underline underline-offset-2">Credits</Link>
        </p>
      </div>
    </div>
  );
}
