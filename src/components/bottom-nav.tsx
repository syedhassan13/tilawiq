"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarRange, Home, Settings, Trophy } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const items = [
  { href: "/today", key: "today", Icon: Home },
  { href: "/plan", key: "plan", Icon: CalendarRange },
  { href: "/reader", key: "reader", Icon: BookOpen },
  { href: "/progress", key: "progress", Icon: Trophy },
  { href: "/settings", key: "more", Icon: Settings },
];

export function BottomNav() {
  const path = usePathname();
  const t = useT();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-[#052E25]/95 backdrop-blur mb-safe" aria-label="Main">
      <ul className="mx-auto flex max-w-xl items-stretch justify-around">
        {items.map(({ href, key, Icon }) => {
          const active = path === href || path.startsWith(href + "/");
          return (
            <li key={href} className="flex-1">
              <Link href={href} className={cn("flex flex-col items-center gap-0.5 py-2.5 text-[11px] transition-colors", active ? "text-gold" : "text-muted-foreground hover:text-cream")} aria-current={active ? "page" : undefined}>
                <Icon className={cn("size-5", active && "drop-shadow-[0_0_6px_rgba(212,162,76,.6)]")} />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
