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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-navy/90 pb-safe backdrop-blur-xl"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {tabs.map(({ key, href, icon: Icon }) => {
          const active = owner === key;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active ? "text-paper" : "text-muted"
                }`}
              >
                <span
                  className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-300 ${
                    active ? "bg-blue" : "bg-transparent"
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
