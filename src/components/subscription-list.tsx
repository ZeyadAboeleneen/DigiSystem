import Link from "next/link";
import { RefreshCw } from "lucide-react";
import type { Dict } from "@/i18n/en";
import { fmt, formatDate, formatMoney, type Lang } from "@/lib/format";
import type { Cycle } from "@/lib/schemas";

type Sub = {
  id: string;
  name: string;
  clientPrice: { toString(): string };
  clientCurrency: string;
  cycle: Cycle;
  active: boolean;
  cycles: { dueAt: Date }[];
};

/** A job's subscriptions: what the client pays, how often, and the next date. Each opens its renewal. */
export function SubscriptionList({ list, t, lang }: { list: Sub[]; t: Dict; lang: Lang }) {
  const s = t.renewals.sub;
  return (
    <ul className="divide-y divide-line">
      {list.map((r) => (
        <li key={r.id}>
          <Link href={`/renewals/${r.id}`} aria-label={r.name} className="flex min-h-11 items-center gap-2 py-2 text-sm">
            <RefreshCw size={14} aria-hidden className="shrink-0 text-blue-tint" />
            <span className="font-semibold">
              {formatMoney(r.clientPrice, r.clientCurrency, lang)} {s.every[r.cycle]}
            </span>
            <span className="ms-auto text-xs text-muted">
              {!r.active ? s.stopped : r.cycles[0] ? fmt(s.next, { date: formatDate(r.cycles[0].dueAt, lang) }) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
