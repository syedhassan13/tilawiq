"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase/client";
import { LogoMark } from "@/components/logo";

/** Landing page for e-mail confirmation and password-reset links. The Supabase client exchanges the code in the URL itself. */
function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return router.replace("/");
    const next = params.get("next") || "/login";
    const err = params.get("error_description") || new URLSearchParams(window.location.hash.slice(1)).get("error_description");
    if (err) return setFailed(true);
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      router.replace(next === "/login" ? "/today" : next);
    };
    const { data } = sb.auth.onAuthStateChange((_e, session) => session && go());
    sb.auth.getSession().then(({ data: d }) => d.session && go());
    const t = setTimeout(() => !done && setFailed(true), 12000);
    return () => {
      clearTimeout(t);
      data.subscription.unsubscribe();
    };
  }, [router, params]);

  return (
    <div className=" grid min-h-dvh place-items-center px-6 text-center">
      {failed ? (
        <div className="space-y-3">
          <p className="font-display text-2xl text-ink">That link has expired</p>
          <p className="text-sm text-ink-muted">Request a new one and open it on the same device.</p>
          <Link href="/login" className="text-vermillion underline underline-offset-2">Back to sign in</Link>
        </div>
      ) : (
        <div className="flex animate-pulse flex-col items-center gap-3">
          <LogoMark size={64} />
          <p className="text-sm text-ink-muted">Signing you in…</p>
        </div>
      )}
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <Callback />
    </Suspense>
  );
}
