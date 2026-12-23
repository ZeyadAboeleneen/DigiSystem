import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Amount, MoneyRow } from "@/components/money";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { formatMonth } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { addMonths, currentMonth, monthOf, pi } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.close.title };
}

/** Every month from the first recorded money to last month, newest first, with its status. */
export default async function ClosesPage() {
  await requirePartner();
  const { t, lang } = await getI18n();
  const ct = t.money.close;
  const [firstPayment, firstExpense, closes] = await Promise.all([
    db.payment.findFirst({ where: { deletedAt: null }, orderBy: { receivedAt: "asc" }, select: { receivedAt: true } }),
    db.expense.findFirst({ where: { deletedAt: null }, orderBy: { paidAt: "asc" }, select: { paidAt: true } }),
    db.monthClose.findMany(),
  ]);
  const firsts = [firstPayment?.receivedAt, firstExpense?.paidAt].filter((d): d is Date => !!d).map(monthOf).sort();
  const last = addMonths(currentMonth(), -1);
  const months: string[] = [];
  if (firsts[0]) for (let m = last; m >= firsts[0]; m = addMonths(m, -1)) months.push(m);
  const byMonth = new Map(closes.map((c) => [monthOf(c.month), c]));

  return (
    <>
      <PageHeader title={ct.title} subtitle={ct.subtitle} back={{ href: "/money", label: t.money.title }} />
      <div className="px-5">
        <Card>
          {months.length === 0 ? (
            <Empty title={ct.noMonths} hint={ct.noMonthsHint} />
          ) : (
            <div className="divide-y divide-line">
              {months.map((m) => {
                const c = byMonth.get(m);
                const closed = c && !c.reopenedAt;
                return (
                  <MoneyRow
                    key={m}
                    href={`/money/close/${m}`}
                    title={formatMonth(m, lang)}
                    sub={
                      closed ? (
                        <Badge tone="good">
                          <Lock size={11} aria-hidden className="me-1 inline" />
                          {t.money.closed}
                        </Badge>
                      ) : (
                        <Badge tone="warn">{t.money.open}</Badge>
                      )
                    }
                    amount={closed ? <Amount p={pi(c.netEgp)} lang={lang} tone /> : t.app.none}
                  />
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
