import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Notice } from "@/components/ui";
import type { Dict } from "@/i18n/en";
import { deleteMoneyRow, restoreMoneyRow } from "@/lib/money-actions";
import { formatMonth, formatMoney, type Lang } from "@/lib/format";

type Kind = "payment" | "expense" | "transfer" | "payout";

/** Piasters → formatted money; red when negative if asked. */
export function Amount({ p, currency = "EGP", lang, tone = false }: { p: number; currency?: string; lang: Lang; tone?: boolean }) {
  return <span className={tone && p < 0 ? "text-danger" : undefined}>{formatMoney(p / 100, currency, lang)}</span>;
}

function addMonth(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** ‹ December 2026 › — links that keep the rest of the URL simple. */
export function MonthSwitcher({ m, href, t, lang, max }: { m: string; href: (m: string) => string; t: Dict; lang: Lang; max?: string }) {
  const next = addMonth(m, 1);
  const canNext = !max || next <= max;
  const arrow = "flex size-10 items-center justify-center rounded-full border border-line text-paper";
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-1">
      <Link href={href(addMonth(m, -1))} aria-label={t.money.prevMonth} className={arrow}>
        <ChevronLeft size={20} aria-hidden className="rtl:hidden" />
        <ChevronRight size={20} aria-hidden className="ltr:hidden" />
      </Link>
      <p className="text-[15px] font-bold">{formatMonth(m, lang)}</p>
      {canNext ? (
        <Link href={href(next)} aria-label={t.money.nextMonth} className={arrow}>
          <ChevronRight size={20} aria-hidden className="rtl:hidden" />
          <ChevronLeft size={20} aria-hidden className="ltr:hidden" />
        </Link>
      ) : (
        <span className="size-10" aria-hidden />
      )}
    </div>
  );
}

/** One tap deletes; the next page offers Undo (no confirm dialog, spec §7.2). */
export function DeleteButton({ kind, id, back, label }: { kind: Kind; id: string; back: string; label: string }) {
  return (
    <form action={deleteMoneyRow.bind(null, kind, id, back)}>
      <button type="submit" className="flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-danger">
        <Trash2 size={16} aria-hidden />
        {label}
      </button>
    </form>
  );
}

/** Reads ?deleted=kind:id and offers to restore it. */
export function DeletedNotice({ deleted, back, t }: { deleted?: string; back: string; t: Dict }) {
  const [kind, id] = (deleted ?? "").split(":");
  if (!id || !["payment", "expense", "transfer", "payout"].includes(kind)) return null;
  return (
    <Notice
      action={
        <form action={restoreMoneyRow.bind(null, kind as Kind, id, back)}>
          <button type="submit" className="h-9 rounded-full px-3 text-sm font-bold text-blue-tint">
            {t.app.undo}
          </button>
        </form>
      }
    >
      {t.money.deleted}
    </Notice>
  );
}

/** A plain list row: title + sub line on the start side, amount on the end side. */
export function MoneyRow({ href, title, sub, amount }: { href?: string; title: ReactNode; sub?: ReactNode; amount: ReactNode }) {
  const body = (
    <>
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold">{title}</p>
        {sub && <p className="truncate text-xs text-muted">{sub}</p>}
      </div>
      <span className="shrink-0 text-sm font-bold">{amount}</span>
    </>
  );
  return href ? (
    <Link href={href} className="flex min-h-14 items-center justify-between gap-3 py-2.5 transition-colors active:bg-surface-2">
      {body}
    </Link>
  ) : (
    <div className="flex min-h-14 items-center justify-between gap-3 py-2.5">{body}</div>
  );
}

/** The two everyday actions, always one tap away above the tab bar (spec §7 Money). */
export function MoneyBar({ t, m }: { t: Dict; m?: string }) {
  const q = m ? `?back=${encodeURIComponent(`/money?m=${m}`)}` : "";
  return (
    <div className="sticky bottom-above-nav z-10 mt-6 grid grid-cols-2 gap-3 bg-navy/90 px-5 py-2.5 backdrop-blur">
      <Link href={`/money/payments/new${q}`} className="flex h-12 items-center justify-center rounded-2xl bg-green text-[15px] font-bold text-navy">
        + {t.money.add.payment}
      </Link>
      <Link href={`/money/expenses/new${q}`} className="flex h-12 items-center justify-center rounded-2xl border border-line bg-surface text-[15px] font-bold">
        + {t.money.add.expense}
      </Link>
    </div>
  );
}
