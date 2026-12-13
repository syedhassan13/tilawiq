"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CloudUpload, X } from "lucide-react";
import { supabaseConfigured } from "@/lib/supabase/client";
import { useCloud } from "@/lib/cloud";
import { useStore } from "@/lib/store";

const KEY = "tilawiq-save-banner-dismissed";

/** Nudges guests (not demo) to create an account so their plan survives a cleared browser or a new phone. */
export function SaveAccountBanner() {
  const signedIn = useCloud((c) => !!c.userId);
  const status = useCloud((c) => c.status);
  const isDemo = useStore((s) => s.isDemo);
  const [hidden, setHidden] = useState(true);
  useEffect(() => setHidden(localStorage.getItem(KEY) === "1"), []);
  if (!supabaseConfigured || signedIn || status === "syncing" || isDemo || hidden) return null;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-gold bg-gold-wash p-3" role="note">
      <CloudUpload className="mt-0.5 size-5 shrink-0 text-gold-text" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-ink">Keep your plan safe</p>
        <p className="text-xs text-ink-muted">Your plan lives only in this browser. Create a free account to save it and use it on any device.</p>
        <Link href="/login?mode=up" className="mt-1 inline-block text-xs font-semibold text-vermillion underline underline-offset-2">Create free account</Link>
      </div>
      <button type="button" aria-label="Dismiss" className="text-ink-muted" onClick={() => { localStorage.setItem(KEY, "1"); setHidden(true); }}>
        <X className="size-4" />
      </button>
    </div>
  );
}
