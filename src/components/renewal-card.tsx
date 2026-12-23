import Link from "next/link";
import { RefreshCw } from "lucide-react";
import type { Dict } from "@/i18n/en";
import { daysFromToday, fmt, formatDate, formatMoney, type Lang } from "@/lib/format";
import { renewNow } from "@/lib/actions";
import { noticeDays } from "@/lib/cycles";
import type { Cycle } from "@/lib/schemas";
import { marginOf } from "@/lib/renewals";
import { Badge } from "@/components/ui";

type Money = { toString(): string };
export type RenewalCardData = {
  id: string;
  name: string;
  renewedBy: string;
  cycle: Cycle;
  active: boolean;
  costAmount: Money;
  costCurrency: string;
  clientPrice: Money;
  clientCurrency: string;
  client: { id: string; name: string } | null;
  dueAt: Date | null;
};

/** Due state badge: overdue (red), within the alert window (amber), later (neutral). */
export function DueBadge({ dueAt, alertDays, t }: { dueAt: Date; alertDays: number; t: Dict["renewals"] }) {
  const days = daysFromToday(dueAt);
  if (days < 0) return <Badge tone="bad">{fmt(t.overdue, { days: -days })}</Badge>;
  if (days === 0) return <Badge tone="bad">{t.dueToday}</Badge>;
  if (days <= alertDays) return <Badge tone="warn">{fmt(t.dueIn, { days })}</Badge>;
  return <Badge>{fmt(t.dueIn, { days })}</Badge>;
}

/**
 * One renewal: what we pay and what the client pays side by side (spec §4.5),
 * the display-only margin, and the "mark renewed" action.
 */
export function RenewalCard({
  r,
  t,
  lang,
  alertDays,
  back,
  showClient = true,
}: {
  r: RenewalCardData;
  t: Dict;
  lang: Lang;
  alertDays: number;
  back: string;
  showClient?: boolean;
}) {
  const tr = t.renewals;
  const per = tr.perCycle[r.cycle];
  const margin = marginOf(r);
  const clientOwned = r.renewedBy === "client";

  return (
    <article className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/renewals/${r.id}`} dir="auto" className="block truncate text-[15px] font-bold hover:text-blue-tint rtl:text-right">
            {r.name}
          </Link>
          {showClient && r.client && (
            <Link href={`/clients/${r.client.id}?tab=renewals`} className="mt-0.5 block truncate text-xs text-muted">
              {r.client.name}
            </Link>
          )}
        </div>
        {!r.active ? (
          <Badge>{tr.inactive}</Badge>
        ) : r.dueAt ? (
          <DueBadge dueAt={r.dueAt} alertDays={noticeDays(r.cycle, alertDays)} t={tr} />
        ) : null}
      </div>

      {clientOwned ? (
        <p className="mt-3 text-xs text-muted">
          {tr.clientRenews} — {tr.clientRenewsHint}
        </p>
      ) : (
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-navy/60 px-2 py-2">
            <dt className="text-[11px] text-muted">{tr.wePay}</dt>
            <dd className="mt-0.5 text-sm font-bold">
              {formatMoney(r.costAmount, r.costCurrency, lang)}
              <span className="block text-[10px] font-normal text-muted">{per}</span>
            </dd>
          </div>
          <div className="rounded-xl bg-navy/60 px-2 py-2">
            <dt className="text-[11px] text-muted">{tr.clientPays}</dt>
            <dd className="mt-0.5 text-sm font-bold">
              {formatMoney(r.clientPrice, r.clientCurrency, lang)}
              <span className="block text-[10px] font-normal text-muted">{per}</span>
            </dd>
          </div>
          <div className="rounded-xl bg-navy/60 px-2 py-2">
            <dt className="text-[11px] text-muted">{tr.margin}</dt>
            <dd
              className={`mt-0.5 text-sm font-bold ${margin && margin.amount < 0 ? "text-danger" : margin ? "text-green-tint" : "text-muted"}`}
              title={margin ? undefined : tr.marginNeedsFx}
            >
              {margin ? formatMoney(margin.amount, margin.currency, lang) : t.app.none}
            </dd>
          </div>
        </dl>
      )}

      {r.active && r.dueAt && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">
            {tr.nextDue}: <span className="whitespace-nowrap text-paper">{formatDate(r.dueAt, lang)}</span>
          </p>
          <form action={renewNow.bind(null, r.id, back)}>
            <button
              type="submit"
              className="relative flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3 text-xs font-bold before:absolute before:-inset-1 text-paper transition active:scale-[0.97]"
            >
              <RefreshCw size={14} aria-hidden />
              {tr.markRenewed}
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
