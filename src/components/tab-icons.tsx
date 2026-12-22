import { useId } from "react";

// Filled versions of the four tab icons, drawn on lucide's own geometry (24×24, stroke 2,
// round joins) so the outline and filled versions line up exactly when they cross-fade.
// Details inside a filled shape (door, eyes, clasp) are cut out with a mask, so they show
// whatever is behind the icon.

const svg = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "currentColor",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function HouseFilled({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg {...svg} className={className}>
      <mask id={id}>
        <rect width="24" height="24" fill="#fff" stroke="none" />
        <path d="M10 22v-7.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V22z" fill="#000" stroke="none" />
      </mask>
      <path
        mask={`url(#${id})`}
        d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
      />
    </svg>
  );
}

export function UsersFilled({ className }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2z" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" fill="none" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" fill="none" />
    </svg>
  );
}

export function WalletFilled({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg {...svg} className={className}>
      <mask id={id}>
        <rect width="24" height="24" fill="#fff" stroke="none" />
        <circle cx="17.5" cy="14" r="1.6" fill="#000" stroke="none" />
      </mask>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4" fill="none" />
      <path mask={`url(#${id})`} d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}

export function BotFilled({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg {...svg} className={className}>
      <mask id={id}>
        <rect width="24" height="24" fill="#fff" stroke="none" />
        <path d="M9 13v2M15 13v2" stroke="#000" strokeWidth="2.2" />
      </mask>
      <path d="M12 8V4H8" fill="none" />
      <rect mask={`url(#${id})`} width="16" height="12" x="4" y="8" rx="2" />
      <path d="M2 14h2M20 14h2" fill="none" />
    </svg>
  );
}
