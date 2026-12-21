import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal } from "lucide-react";
import { Amount, MoneyRow } from "@/components/money";
import { Card, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { fmt, formatDate, formatMoney } from "@/lib/format";
import { moneyNote } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { partnerPositions, pi } from "@/lib/money";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await db.partner.findUnique({ where: { id: (await params).id }, select: { name: true } }).catch(() => null);
  return { title: p?.name ?? "—" };
}

export default async function PartnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t, lang } = await getI18n();
  const noteText = (n: string | null) => moneyNote(t, n);
  const pt = t.money.partners;
  const position = (await partnerPositions()).find((p) => p.id === id);
  if (!position) notFound();
  const ledger = await db.partnerLedger.findMany({ where: { partnerId: id }, orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }], take: 100 });

  const actions = [
    { href: `/money/payouts/new?partner=${id}&direction=out`, label: pt.payout, icon: ArrowUpFromLine },
    { href: `/money/payouts/new?partner=${id}&direction=in`, label: pt.deposit, icon: ArrowDownToLine },
    { href: `/money/partners/${id}/adjust`, label: pt.adjust, icon: SlidersHorizontal },
  ];
  // Rows that came from a payout open the payout; the rest are read-only history.
  const hrefOf = (r: (typeof ledger)[number]) =>
    r.payoutId ? `/money/payouts/${r.payoutId}` : r.expenseId ? `/money/expenses/${r.expenseId}` : undefined;

  return (
    <>
      <PageHeader title={position.name} back={{ href: "/money/partners", label: pt.title }} />
      <div className="space-y-4 px-5">
        <Card>
          <p className="text-sm text-muted">{position.balance >= 0 ? pt.positive : pt.negative}</p>
          <p className="mt-1 text-3xl font-bold"><Amount p={position.balance} lang={lang} tone /></p>
          {(position.owesTreasury > 0 || position.lentCompany > 0) && (
            <dl className="mt-3 space-y-1 text-sm">
              {position.owesTreasury > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">{pt.owesTreasury}</dt>
                  <dd className="text-warn"><Amount p={position.owesTreasury} lang={lang} /></dd>
                </div>
              )}
              {position.lentCompany > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">{pt.lentCompany}</dt>
                  <dd className="text-green-tint"><Amount p={position.lentCompany} lang={lang} /></dd>
                </div>
              )}
            </dl>
          )}
          {position.balance < 0 && position.lentCompany > 0 ? (
            <p className="mt-3 text-xs text-warn">
              {fmt(pt.coverDeposit, { amount: formatMoney(Math.min(-position.balance, position.lentCompany) / 100, "EGP", lang) })}
            </p>
          ) : (
            <p className="mt-3 text-xs text-muted">{pt.balanceHint}</p>
          )}
        </Card>

        <div className="grid grid-cols-3 gap-2">
          {actions.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface text-sm font-semibold">
              <Icon size={20} aria-hidden className="text-blue-tint" />
              {label}
            </Link>
          ))}
        </div>

        <Card>
          <SectionTitle>{pt.ledger}</SectionTitle>
          {ledger.length === 0 ? (
            <Empty title={pt.noLedger} />
          ) : (
            <div className="divide-y divide-line">
              {ledger.map((r) => (
                <MoneyRow
                  key={r.id}
                  href={hrefOf(r)}
                  title={t.enums.ledgerKind[r.kind]}
                  sub={[formatDate(r.occurredOn, lang), noteText(r.note)].filter(Boolean).join(" · ")}
                  amount={<span className={pi(r.amountEgp) >= 0 ? "text-green-tint" : ""}><Amount p={pi(r.amountEgp)} lang={lang} /></span>}
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
