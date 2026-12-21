"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, House, Users, Wallet } from "lucide-react";

// Spec §7: four tabs, each icon with a text label. Large thumb targets (Fitts).
const tabs = [
  { href: "/", label: "الرئيسية", icon: House },
  { href: "/clients", label: "العملاء", icon: Users },
  { href: "/money", label: "الفلوس", icon: Wallet },
  { href: "/divo", label: "ديڤو", icon: Bot },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-navy/90 pb-safe backdrop-blur-xl"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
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
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
