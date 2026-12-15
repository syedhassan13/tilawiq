"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { BottomNav } from "@/components/bottom-nav";
import { ReminderScheduler } from "@/components/reminder-scheduler";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const onboarded = useStore((s) => s.onboarded);
  const demo = useStore(s => s.isDemo);
  const router = useRouter();
  useEffect(() => {
    if (!onboarded) router.replace("/");
  }, [onboarded, router]);
  if (!onboarded) return null;
  return (
    <div className="app-shell">
      {demo && <button className="p-3 bg-lapis text-white" onClick={() => {
        sessionStorage.removeItem("tilawiq-state-v1-demo");
        window.location.replace("/");
      }}>Exit demo ? return to my plan</button>}
      <main className="pb-safe flex-1 px-4 pt-[22px]">{children}</main>
      <BottomNav />
      {!demo && <ReminderScheduler />}
    </div>
  );
}
