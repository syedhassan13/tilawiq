"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { loadCore } from "@/lib/quran-client";
import { initCloud } from "@/lib/cloud";
import { LogoMark } from "./logo";

/** Hydrates the persisted store, loads the bundled Quran metadata, registers the service worker and syncs <html dir/lang>. */
export function AppProviders({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const uiLang = useStore((s) => s.profile.uiLang);

  useEffect(() => {
    let live = true;
    Promise.resolve(useStore.persist.rehydrate())
      .then(() => loadCore())
      .then(() => {
        useStore.setState({ hydrated: true });
        initCloud();
        if (live) setReady(true);
      })
      .catch(() => live && setReady(true));
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = uiLang;
    document.documentElement.dir = uiLang === "ur" ? "rtl" : "ltr";
  }, [uiLang]);

  if (!ready) {
    return (
      <div className="arch-bg grid min-h-dvh place-items-center">
        <div className="flex flex-col items-center gap-3 animate-pulse">
          <LogoMark size={64} />
          <p className="font-display text-xl gold-text">Tilawiq</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
