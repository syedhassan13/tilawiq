"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/form";
import { Panel } from "@/components/ui-kit";
import { getSupabase } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated");
    router.replace("/today");
  }

  return (
    <div className=" grid min-h-dvh place-items-center px-5">
      <Panel className="w-full max-w-md space-y-4">
        <h1 className="font-display text-2xl text-ink">Choose a new password</h1>
        <form onSubmit={submit} className="space-y-3">
          <Field label="New password" hint="At least 8 characters.">
            <TextInput type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
          </Field>
          <Button type="submit" size="lg" className="h-12 w-full font-semibold" disabled={busy || pw.length < 8}>Update password</Button>
        </form>
      </Panel>
    </div>
  );
}
