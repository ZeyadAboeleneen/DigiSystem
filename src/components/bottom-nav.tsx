"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bot, House, Users, Wallet } from "lucide-react";
import { BotFilled, HouseFilled, UsersFilled, WalletFilled } from "./tab-icons";

// A floating tab bar. Outline icons; the active tab shows a filled icon and its label,
// on a raised pill that glides between tabs on a spring (stiffness 300, damping 30).
//
// How the motion works: each tab has an "activeness" between 0 and 1, moved by its own
// spring. Everything else follows from those four numbers: a tab's label width and
// opacity, the outline/filled cross-fade, and the pill (the activeness-weighted average
// of the tabs' boxes). So the pill and the tabs can never drift apart, a tap mid-flight
// turns it around from wherever it is, and at rest it is plain CSS (globals.css, "Tab bar").

const tabs = [
  { key: "home", href: "/", icon: House, filled: HouseFilled, match: [] as string[] },
  { key: "clients", href: "/clients", icon: Users, filled: UsersFilled, match: ["/clients", "/offers", "/engagements", "/assets"] },
  { key: "money", href: "/money", icon: Wallet, filled: WalletFilled, match: ["/money"] },
  { key: "divo", href: "/divo", icon: Bot, filled: BotFilled, match: ["/divo"] },
] as const;

export type NavLabels = { main: string; home: string; clients: string; money: string; divo: string };

const STIFFNESS = 300;
const DAMPING = 30;

export function BottomNav({ labels }: { labels: NavLabels }) {
  const pathname = usePathname();
  const owner = tabs.findIndex((t) => t.match.some((m) => pathname.startsWith(m)));
  const current = owner === -1 ? 0 : owner;
  // Move on the tap itself, not when the next screen has loaded.
  const [tapped, setTapped] = useState<{ index: number; from: string } | null>(null);
  const active = tapped && tapped.from === pathname ? tapped.index : current;

  const bar = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLAnchorElement | null)[]>([]);
  const motion = useRef({ w: tabs.map((_, i) => (i === active ? 1 : 0)), v: tabs.map(() => 0), raf: 0, last: 0 });

  /** Put the pill on the active tab's box (at rest). */
  function placePill() {
    const el = items.current[active];
    if (!el || !pill.current || !bar.current) return;
    pill.current.style.width = `${el.offsetWidth}px`;
    pill.current.style.transform = `translateX(${el.offsetLeft}px)`;
    bar.current.dataset.ready = "";
  }

  /** Apply the current activeness values to the tabs and the pill (one frame). */
  function paint() {
    const { w } = motion.current;
    items.current.forEach((el, i) => {
      if (!el) return;
      const a = Math.min(1, Math.max(0, w[i]));
      const label = el.querySelector<HTMLElement>(".tab-label");
      const inner = label?.firstElementChild as HTMLElement | null;
      if (label && inner) {
        label.style.width = `${a * inner.offsetWidth}px`;
        label.style.opacity = String(a);
      }
      el.querySelector<SVGElement>(".tab-icon-filled")?.style.setProperty("opacity", String(a));
      el.querySelector<SVGElement>(".tab-icon-outline")?.style.setProperty("opacity", String(1 - a));
    });
    let x = 0;
    let width = 0;
    items.current.forEach((el, i) => {
      if (!el) return;
      x += w[i] * el.offsetLeft;
      width += w[i] * el.offsetWidth;
    });
    if (pill.current) {
      pill.current.style.width = `${width}px`;
      pill.current.style.transform = `translateX(${x}px)`;
    }
  }

  /** Hand the tabs back to CSS once the motion has settled. */
  function rest() {
    items.current.forEach((el) => {
      if (!el) return;
      const label = el.querySelector<HTMLElement>(".tab-label");
      label?.style.removeProperty("width");
      label?.style.removeProperty("opacity");
      el.querySelector<SVGElement>(".tab-icon-filled")?.style.removeProperty("opacity");
      el.querySelector<SVGElement>(".tab-icon-outline")?.style.removeProperty("opacity");
    });
    placePill();
  }

  // A new active tab: spring every tab toward on (1) or off (0).
  useLayoutEffect(() => {
    const m = motion.current;
    const target = tabs.map((_, i) => (i === active ? 1 : 0));
    const settled = m.w.every((w, i) => w === target[i]);
    if (settled) {
      if (!m.raf) placePill();
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Keep the pill, move it instantly.
      cancelAnimationFrame(m.raf);
      m.raf = 0;
      m.w = target;
      m.v = target.map(() => 0);
      rest();
      return;
    }
    const step = (now: number) => {
      const dt = Math.min(1 / 30, (now - (m.last || now)) / 1000 || 1 / 60);
      m.last = now;
      // A few small steps per frame keep the spring stable on slow frames.
      for (let s = 0; s < 4; s++) {
        const h = dt / 4;
        for (let i = 0; i < m.w.length; i++) {
          const a = -STIFFNESS * (m.w[i] - target[i]) - DAMPING * m.v[i];
          m.v[i] += a * h;
          m.w[i] += m.v[i] * h;
        }
      }
      const done = m.w.every((w, i) => Math.abs(w - target[i]) < 0.001 && Math.abs(m.v[i]) < 0.01);
      if (done) {
        m.w = target;
        m.v = target.map(() => 0);
        m.raf = 0;
        m.last = 0;
        rest();
        return;
      }
      paint();
      m.raf = requestAnimationFrame(step);
    };
    cancelAnimationFrame(m.raf);
    m.last = 0;
    paint(); // first frame before the browser paints: nothing flashes to the new layout
    m.raf = requestAnimationFrame(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- placePill/paint/rest only read refs
  }, [active]);

  // At rest, keep the pill on its tab after any other change: a language switch flips
  // the direction and changes the labels without changing the active tab.
  useLayoutEffect(() => {
    if (!motion.current.raf) placePill();
  });

  // Re-place the pill when the bar changes size (rotation, fonts arriving).
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (!motion.current.raf) placePill();
    });
    ro.observe(el);
    document.fonts?.ready.then(() => {
      if (!motion.current.raf) placePill();
    });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(motion.current.raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <nav aria-label={labels.main} className="tabbar-wrap">
      <div ref={bar} className="tabbar">
        <span ref={pill} className="tab-pill" aria-hidden />
        {tabs.map(({ key, href, icon: Outline, filled: Filled }, i) => {
          const on = i === active;
          return (
            <Link
              key={key}
              ref={(el) => {
                items.current[i] = el;
              }}
              href={href}
              aria-label={labels[key]}
              aria-current={i === current ? "page" : undefined}
              data-active={on ? "" : undefined}
              onClick={() => i !== current && setTapped({ index: i, from: pathname })}
              className="tab group"
            >
              <span className="tab-icons">
                <Outline size={21} strokeWidth={2} aria-hidden className="tab-icon-outline" />
                <Filled className="tab-icon-filled" />
              </span>
              <span className="tab-label" aria-hidden>
                <span>{labels[key]}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
