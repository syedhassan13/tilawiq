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
    <div className="app-shell">
      <main className="pb-safe flex-1 px-4 pt-[22px]">{children}</main>
      <BottomNav />
      <ReminderScheduler />
    </div>
  );
}
