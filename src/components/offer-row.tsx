import { MoneyRow } from "@/components/money";
import { Badge } from "@/components/ui";
import type { Dict } from "@/i18n/en";
import type { Cycle } from "@/lib/schemas";
import { daysFromToday, fmt, formatDate, formatMoney, type Lang } from "@/lib/format";

type Offer = {
  id: string;
  title: string;
  price: { toString(): string };
  currency: string;
  subPrice: { toString(): string } | null;
  subCycle: Cycle | null;
  status: "lead" | "offer_sent" | "in_progress" | "delivered" | "cancelled" | "lost";
  followUpAt: Date | null;
  client: { name: string };
};

export function OfferRow({ o, t, lang }: { o: Offer; t: Dict; lang: Lang }) {
  const late = o.followUpAt && daysFromToday(o.followUpAt) <= 0;
  const when = o.followUpAt ? (daysFromToday(o.followUpAt) === 0 ? t.offers.followToday : fmt(t.offers.followOn, { date: formatDate(o.followUpAt, lang) })) : null;
  return (
    <MoneyRow
      href={`/offers/${o.id}`}
      title={<span dir="auto">{o.client.name}</span>}
      sub={
        <>
          <span dir="auto">{o.title}</span>
          {o.subPrice && o.subCycle && <span> · {formatMoney(o.subPrice, o.currency, lang)} {t.renewals.sub.every[o.subCycle]}</span>}
          {when && <span className={late ? "font-semibold text-warn" : undefined}> · {when}</span>}
        </>
      }
      amount={
        Number(o.price.toString()) > 0 ? formatMoney(o.price, o.currency, lang) : <Badge>{t.offers.noPrice}</Badge>
      }
    />
  );
}
