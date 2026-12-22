import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, Scale, SlidersHorizontal } from "lucide-react";
import { Amount, MoneyRow } from "@/components/money";
import { Card, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { withCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { fmt, formatDate, formatMoney, formatMonth } from "@/lib/format";
import { moneyNote, walletLabel } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { currentMonth, partnerPositions, pi, planClose, walletsWithBalances } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.partners.title };
}

export default async function PartnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Private: another partner's account looks like a page that does not exist.
  if (id !== (await requirePartner()).id) notFound();
  const { t: base, lang } = await getI18n();
  const t = await withCategories(base, lang);
  const noteText = (n: string | null) => moneyNote(t, n);
  const pt = t.money.partners;
  const position = (await partnerPositions()).find((p) => p.id === id);
  if (!position) notFound();
  const ledger = await db.partnerLedger.findMany({ where: { partnerId: id }, orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }], take: 500 });

  // Where the balance comes from: the whole ledger by kind, so these lines always add up to the balance.
  const m = currentMonth();
  const [totals, plan, wallets] = await Promise.all([
    db.partnerLedger.groupBy({ by: ["kind"], where: { partnerId: id }, _sum: { amountEgp: true } }),
    planClose(m),
    walletsWithBalances(),
  ]);
  const ORDER = ["share", "paid_personally", "deposit", "loan_to_company_repaid", "payout", "treasury_loan_deducted", "treasury_loan", "loan_to_company", "adjustment"];
  const summary = totals
    .map((x) => ({ kind: x.kind, amount: pi(x._sum.amountEgp) }))
    .filter((x) => x.amount !== 0)
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const soFar = plan.locked ? undefined : plan.shares.find((s) => s.partnerId === id);
  // Company money sitting in this partner's own accounts: not theirs, so it is not part of the balance.
  const holding = wallets.filter((w) => w.holderPartnerId === id);

  const actions = [
    { href: `/money/payouts/new?direction=out`, label: pt.payout, icon: ArrowUpFromLine },
    { href: `/money/payouts/new?direction=in`, label: pt.deposit, icon: ArrowDownToLine },
    { href: `/money/partners/${id}/adjust`, label: pt.adjust, icon: SlidersHorizontal },
  ];
  // Rows that came from a payout open the payout; the rest are read-only history.
  const hrefOf = (r: (typeof ledger)[number]) =>
    r.payoutId ? `/money/payouts/${r.payoutId}` : r.expenseId ? `/money/expenses/${r.expenseId}` : undefined;

  return (
    <>
      <PageHeader title={pt.title} subtitle={position.name} back={{ href: "/money", label: t.money.title }} />
      <div className="space-y-4 px-5">
        <Card>
          <p className="text-sm text-muted">{position.balance === 0 ? pt.settled : position.balance > 0 ? pt.positive : pt.negative}</p>
          <p className="mt-1 text-2xl font-bold"><Amount p={position.balance} lang={lang} tone /></p>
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

        {summary.length > 0 && (
          <Card>
            <SectionTitle>{pt.summary}</SectionTitle>
            <dl className="divide-y divide-line text-sm">
              {summary.map((x) => (
                <div key={x.kind} className="flex justify-between gap-4 py-2">
                  <dt className="text-muted">{t.enums.ledgerKind[x.kind]}</dt>
                  <dd className="font-bold"><Amount p={x.amount} lang={lang} tone /></dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 py-2">
                <dt className="font-semibold">{pt.balance}</dt>
                <dd className="font-bold"><Amount p={position.balance} lang={lang} tone /></dd>
              </div>
            </dl>
          </Card>
        )}

        {soFar && soFar.share > 0 && (
          <Card>
            <div className="flex justify-between gap-4 text-sm">
              <span className="font-semibold">{fmt(pt.soFar, { month: formatMonth(m, lang) })}</span>
              <span className="font-bold"><Amount p={soFar.share - soFar.deduction} lang={lang} /></span>
            </div>
            <p className="mt-1 text-xs text-muted">{pt.soFarHint}</p>
          </Card>
        )}

        {holding.length > 0 && (
          <Card>
            <SectionTitle>{pt.holding}</SectionTitle>
            <div className="divide-y divide-line">
              {holding.map((w) => (
                <MoneyRow key={w.id} href={`/money/wallets/${w.id}`} title={walletLabel(w)} amount={<Amount p={w.balance} currency={w.currency} lang={lang} tone />} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">{pt.holdingHint}</p>
          </Card>
        )}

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

        <Link href="/money/partners/shares" className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-semibold">
          <Scale className="size-4" aria-hidden />
          {pt.shares}
        </Link>
      </div>
    </>
  );
}
