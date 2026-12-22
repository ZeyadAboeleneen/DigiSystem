"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { NodeNetwork } from "./brand-art";

// The app's opening: the hexagon assembles from its own facets, the name is revealed,
// brand ribbons sweep across, and the logo flies to its place on the screen underneath
// (any element marked data-intro-target). Plays once per app session.
//
// The timeline is pure CSS (globals.css, "Intro"), so it starts with the first paint,
// before any script. Script only measures where the logo should land and cleans up.
// The final mark is always the untouched brand file: the pieces are clipped copies of it.

const KEY = "dgv-intro";
const END_MS = 3400; // after the overlay has faded and the page's own entrance has finished

// Six facets: rays from the centre through the hexagon's corners, out to the image edges.
const facets = [
  "50% 50%, 50% 0, 100% 0, 100% 25%",
  "50% 50%, 100% 25%, 100% 75%",
  "50% 50%, 100% 75%, 100% 100%, 50% 100%",
  "50% 50%, 50% 100%, 0 100%, 0 75%",
  "50% 50%, 0 75%, 0 25%",
  "50% 50%, 0 25%, 0 0, 50% 0",
];
// Each facet arrives from its own side, turning as it comes.
const angles = [-60, 0, 60, 120, 180, 240];
const turns = [-38, 26, -30, 34, -24, 40];

// The lockup in the brand file (logo-on-dark, 1074×353): our cut covers x 33..1038, y 16..330.
const SRC = { w: 1074, h: 353, x: 33, y: 16, cutW: 1005 };

/** Position on screen ignoring transforms and animations (they may be mid-flight). */
function layoutBox(el: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x: x - window.scrollX, y: y - window.scrollY, w: el.offsetWidth, h: el.offsetHeight };
}

const noop = () => () => {};
const alreadySeen = () => Boolean(document.documentElement.dataset.intro);

export function Intro() {
  const seen = useSyncExternalStore(noop, alreadySeen, () => false);
  const [done, setDone] = useState(false);
  const lockup = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (seen) return;
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {}

    // Land on the real logo of the screen underneath, if it has one.
    const target = document.querySelector<HTMLElement>("[data-intro-target]");
    if (target && lockup.current && root.current && target.offsetWidth > 0) {
      const t = layoutBox(target);
      const l = layoutBox(lockup.current);
      const tx = t.x + (t.w * SRC.x) / SRC.w;
      const ty = t.y + (t.h * SRC.y) / SRC.h;
      const s = (t.w * SRC.cutW) / SRC.w / l.w;
      root.current.style.setProperty("--fly-x", `${tx - l.x}px`);
      root.current.style.setProperty("--fly-y", `${ty - l.y}px`);
      root.current.style.setProperty("--fly-s", String(s));
    }

    const timer = setTimeout(finish, END_MS);
    return () => clearTimeout(timer);
  }, [seen]);

  function finish() {
    document.documentElement.dataset.intro = "seen";
    setDone(true);
  }

  if (seen || done) return null;

  return (
    <div ref={root} className="intro" aria-hidden onClick={finish}>
      <div className="intro-bg">
        <NodeNetwork className="intro-net" delay="0.2s" />
        <div className="intro-ribbon intro-ribbon-1" />
        <div className="intro-ribbon intro-ribbon-2" />
        <div className="intro-ribbon intro-ribbon-3" />
      </div>
      <div ref={lockup} className="intro-lockup" dir="ltr">
        <div className="intro-mark">
          <svg className="intro-hex" viewBox="0 0 100 100" aria-hidden>
            <polygon points="50,2 92,26 92,74 50,98 8,74 8,26" />
          </svg>
          <svg className="intro-hex intro-hex-2" viewBox="0 0 100 100" aria-hidden>
            <polygon points="50,2 92,26 92,74 50,98 8,74 8,26" />
          </svg>
          {facets.map((clip, i) => {
            const a = (angles[i] * Math.PI) / 180;
            return (
              <div
                key={i}
                className="intro-facet"
                style={
                  {
                    "--i": i,
                    "--clip": `polygon(${clip})`,
                    "--dx": `${Math.round(Math.cos(a) * 150)}px`,
                    "--dy": `${Math.round(Math.sin(a) * 150)}px`,
                    "--turn": `${turns[i]}deg`,
                  } as CSSProperties
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- six clipped copies of one small file */}
                <img src="/brand/mark-on-dark.webp" alt="" draggable={false} />
              </div>
            );
          })}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="intro-whole" src="/brand/mark-on-dark.webp" alt="" draggable={false} />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="intro-name" src="/brand/name-on-dark.webp" alt="" draggable={false} />
      </div>
    </div>
  );
}
