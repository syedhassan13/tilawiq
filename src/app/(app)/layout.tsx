"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { BottomNav } from "@/components/bottom-nav";
import { ReminderScheduler } from "@/components/reminder-scheduler";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const onboarded = useStore((s) => s.onboarded);
  const router = useRouter();
  useEffect(() => {
    if (!onboarded) router.replace("/");
  }, [onboarded, router]);
  if (!onboarded) return null;
  return (
    <>
      <main className="pb-safe mx-auto w-full max-w-xl flex-1 px-4 pt-4">{children}</main>
      <BottomNav />
      <ReminderScheduler />
    </>
  );
}
