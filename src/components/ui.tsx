import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Screen header: title on the start side, optional action on the end side. */
export function PageHeader({
  title,
  subtitle,
  action,
  back,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="px-5 pt-5 pb-4">
      {back && (
        <Link href={back.href} className="mb-1.5 inline-flex h-9 items-center gap-1 text-[13px] font-semibold text-blue-tint">
          <ChevronLeft size={18} aria-hidden className="rtl:hidden" />
          <ChevronRight size={18} aria-hidden className="ltr:hidden" />
          {back.label}
        </Link>
      )}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 dir="auto" className="truncate text-xl font-bold tracking-tight rtl:text-right">{title}</h1>
          {/* Brand accent: blue leads into green. */}
          <span aria-hidden className="mt-1.5 block h-[3px] w-7 rounded-full bg-linear-to-r from-blue-tint to-green-tint" />
          {subtitle && <p className="mt-2 text-[13px] text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-[var(--radius-card)] border border-line/80 bg-surface/90 p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)] ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold text-muted">{children}</h2>
      {action}
    </div>
  );
}

/** Spec principle 4: never invent numbers — when there is no data, say so plainly. */
export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-center">
      <p className="text-sm font-semibold">{title}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** The one primary action of a screen. */
export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="relative flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-green px-3.5 text-[13px] before:absolute before:-inset-0.5 font-bold text-navy shadow-[0_8px_22px_-10px_rgb(27_165_86/0.8)] transition active:scale-[0.97]"
    >
      {children}
    </Link>
  );
}

export function SecondaryLink({ href, children, external = false }: { href: string; children: ReactNode; external?: boolean }) {
  const cls =
    "relative flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] before:absolute before:-inset-0.5 font-semibold text-paper transition active:scale-[0.97] active:bg-surface-2";
  // Files (PDFs) open in their own view, outside the app's router.
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

const tones = {
  neutral: "bg-surface-2 text-muted",
  good: "bg-green/15 text-green-tint",
  warn: "bg-warn/15 text-warn",
  bad: "bg-danger/15 text-danger",
  info: "bg-blue/25 text-blue-tint",
};

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: keyof typeof tones }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** A tappable row in a list. */
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors active:bg-surface-2">
      {children}
    </Link>
  );
}

/** Inline confirmation with undo (spec §7.2: undo, don't confirm). */
export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="status"
      className="animate-confirm flex items-center justify-between gap-3 rounded-2xl border border-green/40 bg-green/10 px-4 py-3 text-sm"
    >
      <span>{children}</span>
      {action}
    </div>
  );
}
