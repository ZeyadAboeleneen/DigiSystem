import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { Amount, MoneyRow } from "@/components/money";
import { Card, Empty, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { withCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { walletLabel } from "@/lib/fields";
import { fmt, formatDate, formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { pi, walletBalance } from "@/lib/money";
import { categoryLabel } from "@/lib/money-data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requirePartner();
  const w = await db.wallet.findUnique({ where: { id: (await params).id }, select: { name: true } }).catch(() => null);
  return { title: w?.name ?? "—" };
}

type Line = { id: string; href?: string; date: Date; title: string; sub?: string; amount: number; currency: string };

export default async function WalletPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requirePartner();
  const { t: base, lang } = await getI18n();
  const t = await withCategories(base, lang);
  const w = await db.wallet.findUnique({ where: { id }, include: { holder: true } }).catch(() => null);
  if (!w) notFound();
  const since = { gte: w.openingOn };
  const live = { deletedAt: null };
  const [balance, payments, expenses, tIn, tOut, payouts] = await Promise.all([
    walletBalance(w),
    db.payment.findMany({ where: { ...live, walletId: id, receivedAt: since }, include: { client: { select: { name: true } } }, orderBy: { receivedAt: "desc" }, take: 60 }),
    db.expense.findMany({ where: { ...live, paidFromWalletId: id, paidAt: since }, orderBy: { paidAt: "desc" }, take: 60 }),
    db.transfer.findMany({ where: { ...live, toWalletId: id, occurredOn: since }, include: { fromWallet: true }, orderBy: { occurredOn: "desc" }, take: 30 }),
    db.transfer.findMany({ where: { ...live, fromWalletId: id, occurredOn: since }, include: { toWallet: true }, orderBy: { occurredOn: "desc" }, take: 30 }),
    db.payout.findMany({ where: { ...live, walletId: id, occurredOn: since }, include: { partner: true, treasuryMove: true }, orderBy: { occurredOn: "desc" }, take: 30 }),
  ]);
  // Same rule as the balance: a USD row in an EGP wallet counts as its EGP amount.
  const inW = (r: { amount: { toString(): string }; amountEgp: { toString(): string }; currency: string }) =>
    r.currency === w.currency ? pi(r.amount) : pi(r.amountEgp);

  const lines: Line[] = [
    ...payments.map((p) => ({ id: p.id, href: `/money/payments/${p.id}`, date: p.receivedAt, title: p.client.name, amount: inW(p), currency: w.currency })),
    ...expenses.map((e) => ({ id: e.id, href: `/money/expenses/${e.id}`, date: e.paidAt, title: categoryLabel(t, e.category), sub: e.payee ?? undefined, amount: -inW(e), currency: w.currency })),
    ...tIn.map((x) => ({ id: x.id, href: `/money/transfers/${x.id}`, date: x.occurredOn, title: `← ${walletLabel(x.fromWallet)}`, amount: pi(x.amount), currency: w.currency })),
    ...tOut.map((x) => ({ id: x.id, href: `/money/transfers/${x.id}`, date: x.occurredOn, title: `→ ${walletLabel(x.toWallet)}`, amount: -pi(x.amount) - pi(x.fee), currency: w.currency })),
    ...payouts.map((p) => ({
      id: p.id,
      // The wallet is shared, so the amount shows; whose payout it is stays private.
      href: p.partnerId === me.id ? `/money/payouts/${p.id}` : undefined,
      date: p.occurredOn,
      title: p.partnerId === me.id ? p.partner.name : t.money.partners.another,
      sub: p.treasuryMove ? t.enums.treasuryKind.loan_out : p.direction === "out" ? t.money.partners.payout : t.money.partners.deposit,
      amount: p.direction === "out" ? -pi(p.amount) : pi(p.amount),
      currency: w.currency,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  return (
    <>
      <PageHeader title={walletLabel(w)} subtitle={`${t.enums.walletKind[w.kind]} · ${w.holder ? fmt(t.money.wallets.heldBy, { name: w.holder.name }) : t.money.wallets.company}`} back={{ href: "/money/wallets", label: t.money.wallets.title }} />
      <div className="space-y-4 px-5">
        <Card>
          <p className="text-sm text-muted">{t.money.wallets.balance}</p>
          <p className="mt-1 text-2xl font-bold"><Amount p={balance} currency={w.currency} lang={lang} tone /></p>
          <p className="mt-2 text-xs text-muted">
            {fmt(t.money.wallets.opening, { amount: formatMoney(pi(w.openingBalance) / 100, w.currency, lang), date: formatDate(w.openingOn, lang) })}
          </p>
          <div className="mt-4">
            <SecondaryLink href={`/money/wallets/${id}/edit`}>
              <Pencil size={16} aria-hidden />
              {t.app.edit}
            </SecondaryLink>
          </div>
        </Card>
        <Card>
          <SectionTitle>{t.money.wallets.movements}</SectionTitle>
          {lines.length === 0 ? (
            <Empty title={t.money.wallets.noMovements} />
          ) : (
            <div className="divide-y divide-line">
              {lines.map((l) => (
                <MoneyRow
                  key={l.id}
                  href={l.href}
                  title={l.title}
                  sub={[formatDate(l.date, lang), l.sub].filter(Boolean).join(" · ")}
                  amount={<span className={l.amount >= 0 ? "text-green-tint" : ""}><Amount p={l.amount} currency={l.currency} lang={lang} /></span>}
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
