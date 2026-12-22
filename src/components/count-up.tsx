"use client";

import { useEffect, useState } from "react";
import { formatMoney, type Lang } from "@/lib/format";

/**
 * A money figure that counts up from zero when the screen opens.
 * The server renders the real figure, so without script (or with reduced motion) it simply shows it.
 * Starts after the intro, when the intro is playing.
 */
export function CountUp({ value, currency, lang }: { value: number; currency: string; lang: Lang }) {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (value === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const wait = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--intro-delay")) || 0) * 1000;
    const duration = 1100;
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      setShown(p < 1 ? Math.round(value * eased) : value);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setShown(0);
    const timer = setTimeout(() => (raf = requestAnimationFrame(tick)), wait + 120);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value]);

  return <>{formatMoney(shown, currency, lang)}</>;
}
