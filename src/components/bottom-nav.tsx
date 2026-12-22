"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, House, Users, Wallet } from "lucide-react";

// Spec §7: four tabs, each icon with a text label. Large thumb targets (Fitts).
const tabs = [
  { key: "home", href: "/", icon: House, match: [] as string[] },
  { key: "clients", href: "/clients", icon: Users, match: ["/clients", "/engagements", "/assets"] },
  { key: "money", href: "/money", icon: Wallet, match: ["/money"] },
  { key: "divo", href: "/divo", icon: Bot, match: ["/divo"] },
] as const;

export type NavLabels = { main: string; home: string; clients: string; money: string; divo: string };

export function BottomNav({ labels }: { labels: NavLabels }) {
  const pathname = usePathname();
  const owner = tabs.find((t) => t.match.some((m) => pathname.startsWith(m)))?.key ?? "home";

  return (
    <nav
      aria-label={labels.main}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-navy/85 pb-safe backdrop-blur-xl"
    >
      {/* A hairline of the brand gradient along the top edge. */}
      <span
        aria-hidden
        className="absolute inset-x-0 -top-px h-px bg-linear-to-r from-transparent via-blue-tint/60 to-transparent"
      />
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {tabs.map(({ key, href, icon: Icon }) => {
          const active = owner === key;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`group flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active ? "text-paper" : "text-muted"
                }`}
              >
                <span
                  className={`grid h-8 w-14 place-items-center rounded-full transition-transform group-active:scale-90 ${
                    active ? "nav-pill" : ""
                  }`}
                >
                  <Icon size={20} strokeWidth={active ? 2.4 : 1.8} aria-hidden />
                </span>
                {labels[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
