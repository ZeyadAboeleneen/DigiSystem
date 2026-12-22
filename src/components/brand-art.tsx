import type { CSSProperties } from "react";

// Decorative brand elements from the guidelines: the node network and flowing
// blue–green waves (a moving take on the gradient field). Server-safe, no state.
// Brand rule: at most one or two of these per screen, never on top of the logo.

const W = 1440; // one period of every wave, so sliding by W loops with no seam

/** A filled wave: smooth sine-like top edge across two widths (0..2W), closed at the bottom. */
function wave(amp: number, base: number, periods: number) {
  const half = W / periods / 2;
  let d = `M0 ${base} q ${half / 2} ${-2 * amp} ${half} 0`;
  for (let i = 1; i < periods * 4; i++) d += ` t ${half} 0`;
  return `${d} V 160 H 0 Z`;
}

/**
 * Three layered waves that drift at different speeds. The front layer is navy,
 * so it melts into the page below it.
 */
export function Waves({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1440 160" preserveAspectRatio="none" aria-hidden className={`waves ${className}`}>
      <defs>
        {/* blue → green → blue over one period: repeats with no visible edge */}
        <linearGradient id="wave-bg" gradientUnits="userSpaceOnUse" x1="0" x2={W} spreadMethod="repeat">
          <stop offset="0" stopColor="#11a2eb" />
          <stop offset="0.5" stopColor="#52d766" />
          <stop offset="1" stopColor="#11a2eb" />
        </linearGradient>
        <linearGradient id="wave-mid" gradientUnits="userSpaceOnUse" x1="0" x2={W} spreadMethod="repeat">
          <stop offset="0" stopColor="#156fac" />
          <stop offset="0.5" stopColor="#1ba556" />
          <stop offset="1" stopColor="#156fac" />
        </linearGradient>
      </defs>
      <path className="wave wave-1" d={wave(22, 58, 2)} fill="url(#wave-bg)" opacity="0.35" />
      <path className="wave wave-2" d={wave(17, 84, 3)} fill="url(#wave-mid)" opacity="0.6" />
      <path className="wave wave-3" d={wave(14, 110, 2)} fill="#0d1426" />
    </svg>
  );
}

const nodes: [number, number, number][] = [
  [36, 58, 4], [148, 26, 3], [262, 84, 5], [118, 148, 3], [338, 34, 3],
  [392, 150, 4], [222, 192, 3], [52, 222, 3], [312, 236, 4],
];
const links: [number, number][] = [
  [0, 1], [1, 2], [0, 3], [1, 4], [2, 5], [2, 6], [3, 6], [3, 7], [6, 8], [5, 8], [4, 2],
];

/**
 * The brand's node network: dots joined by thin lines, blue and green nodes.
 * Lines draw themselves in once; nodes breathe slowly.
 */
export function NodeNetwork({ className = "", delay = "0s" }: { className?: string; delay?: string }) {
  return (
    <svg
      viewBox="0 0 420 260"
      fill="none"
      aria-hidden
      className={`node-net ${className}`}
      style={{ "--net-delay": delay } as CSSProperties}
    >
      {links.map(([a, b], i) => (
        <line
          key={`l${i}`}
          x1={nodes[a][0]}
          y1={nodes[a][1]}
          x2={nodes[b][0]}
          y2={nodes[b][1]}
          pathLength={1}
          className="net-line"
          style={{ "--i": i } as CSSProperties}
        />
      ))}
      {nodes.map(([x, y, r], i) => (
        <circle
          key={`n${i}`}
          cx={x}
          cy={y}
          r={r}
          className={`net-node ${i % 2 ? "net-node-green" : "net-node-blue"}`}
          style={{ "--i": i } as CSSProperties}
        />
      ))}
    </svg>
  );
}
