"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Star, STAR_POINTS } from "./ornaments";

const ICON = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function NavIcon({ name }: { name: "today" | "plan" | "namaz" | "progress" | "routine" | "more" }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox={name === "progress" ? "-50 -50 100 100" : "0 0 24 24"} {...ICON} strokeWidth={name === "progress" ? 6 : 1.6}>
      {name === "today" && <path d="M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z" />}
      {name === "plan" && (
        <>
          <rect x="4" y="5" width="16" height="15" rx="1" />
          <path d="M4 10h16M9 3v4M15 3v4" />
        </>
      )}
      {name === "namaz" && (
        <>
          <path d="M5 20v-7a7 7 0 0 1 14 0v7" />
          <path d="M3 20h18M12 3v3" />
        </>
      )}
      {name === "routine" && (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 7v5l3 2" />
        </>
      )}
      {name === "progress" && <polygon points={STAR_POINTS} />}
      {name === "more" && <path d="M4 7h16M4 12h16M4 17h10" />}
    </svg>
  );
}

const BookGlyph = () => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--gold-bright)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5z" />
    <path d="M12 6v13" />
  </svg>
);

const side = [
  { href: "/today", key: "today", icon: "today" },
  { href: "/plan", key: "plan", icon: "plan" },
  { href: "/namaz", key: "namaz", icon: "namaz" },
  null,
  { href: "/progress", key: "progress", icon: "progress" },
  { href: "/routines", key: "routine", icon: "routine" },
  { href: "/settings", key: "more", icon: "more" },
] as const;

export function BottomNav() {
  const path = usePathname();
  const t = useT();
  if (path === "/reader" || path.startsWith("/reader/")) return null; // the reader has its own "Finish sitting" dock
  return (
    <nav className="mb-safe fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-gold bg-vellum" aria-label="Main">
      <ul className="grid h-[78px] grid-cols-7 items-center">
        {side.map((it, i) => {
          if (!it) {
            return (
              <li key="read" className="flex justify-center">
                <Link href="/reader" aria-label={t("reader")} className="relative -mt-[26px] block size-[58px] !text-gold-bright">
                  <svg aria-hidden="true" width="74" height="74" viewBox="-50 -50 100 100" className="pointer-events-none absolute -start-2 -top-2">
                    <circle r="46" fill="none" strokeWidth="1.2" strokeDasharray="2 5" className="tq-svg tq-loop" style={{ stroke: "var(--gold)", animation: "tq-spin 24s linear infinite" }} />
                  </svg>
                  <Star size={58} fill="var(--lapis)" stroke="var(--gold-line)" strokeWidth={2.5} svgClass="tq-loop" svgStyle={{ animation: "tq-breathe 4s ease-in-out infinite" }} />
                  <span className="absolute inset-0 grid place-items-center">
                    <BookGlyph />
                  </span>
                </Link>
              </li>
            );
          }
          const active = path === it.href || path.startsWith(it.href + "/");
          return (
            <li key={it.href + i}>
              <Link href={it.href} aria-current={active ? "page" : undefined} className={cn("flex min-h-12 flex-col items-center justify-center gap-[3px] text-[11px] !no-underline", active ? "font-semibold !text-lapis" : "font-medium !text-ink-muted hover:!text-ink")}>
                <NavIcon name={it.icon} />
                {t(it.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
