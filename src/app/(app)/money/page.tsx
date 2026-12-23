import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, BarChart3, FileText, Landmark, Lock, Users, Wallet, Zap } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Amount, DeletedNotice, MoneyBar, MoneyRow, MonthSwitcher } from "@/components/money";
import { Badge, Card, Empty, Notice, SectionTitle, PageHeader, PrimaryLink } from "@/components/ui";
import { withCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { fmt, formatDate, formatMoney, formatMonth } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { closeOf, currentMonth, isMonthKey, monthFigures, monthRange, pi, walletsWithBalances } from "@/lib/money";
import { categoryLabel } from "@/lib/money-data";
import { walletLabel } from "@/lib/fields";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.title };
}

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ m?: string; deleted?: string; error?: string }> }) {
  await requirePartner();
  const sp = await searchParams;
  const { t: base, lang } = await getI18n();
  const t = await withCategories(base, lang);
  const now = currentMonth();
  const m = isMonthKey(sp.m) && sp.m <= now ? sp.m : now;
  const { start, end } = monthRange(m);
  const live = { deletedAt: null };
  const range = { gte: start, lte: end };

  const [figures, close, wallets, payments, expenses, transfers] = await Promise.all([
    monthFigures(m),
    closeOf(m),
    walletsWithBalances(),
    db.payment.findMany({ where: { ...live, receivedAt: range }, include: { client: { select: { name: true } }, wallet: true }, orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }] }),
    db.expense.findMany({ where: { ...live, paidAt: range }, include: { paidFromWallet: true, paidByPartner: true }, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }] }),
    db.transfer.findMany({ where: { ...live, occurredOn: range }, include: { fromWallet: true, toWallet: true }, orderBy: { occurredOn: "desc" } }),
  ]);
  const closed = !!close && !close.reopenedAt;
  const ended = m < now;
  const here = `/money?m=${m}`;
  const mt = t.money;

  const links = [
    { href: "/money/wallets", label: mt.links.wallets, icon: Wallet },
    { href: "/money/partners", label: mt.links.partners, icon: Users },
    { href: "/money/treasury", label: mt.links.treasury, icon: Landmark },
    { href: "/money/close", label: mt.links.closes, icon: Lock },
    { href: "/money/reports", label: mt.links.reports, icon: BarChart3 },
    { href: "/invoices", label: mt.links.invoices, icon: FileText },
    { href: "/money/transfers/new", label: mt.add.transfer, icon: ArrowLeftRight },
  ];

  return (
    <>
      <PageHeader
        title={mt.title}
        action={
          <PrimaryLink href="/money/quick-sale">
            <Zap size={16} aria-hidden />
            {mt.add.quickSale}
          </PrimaryLink>
        }
      />

      <div className="space-y-4 px-5">
        <MonthSwitcher m={m} href={(x) => `/money?m=${x}`} t={t} lang={lang} max={now} />
        <DeletedNotice deleted={sp.deleted} back={here} t={t} />
        {sp.error === "month_locked" && <Notice>{t.errors.month_locked}</Notice>}

        <Card>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div>
              <dt className="text-xs text-muted">{mt.revenue}</dt>
              <dd className="mt-1 text-[15px] font-bold text-green-tint"><Amount p={figures.revenue} lang={lang} /></dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{mt.expenses}</dt>
              <dd className="mt-1 text-[15px] font-bold"><Amount p={figures.expenses} lang={lang} /></dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{mt.net}</dt>
              <dd className="mt-1 text-[15px] font-bold"><Amount p={figures.net} lang={lang} tone /></dd>
            </div>
          </dl>
          {(figures.treasuryPurchases > 0 || figures.feeEgp > 0) && (
            <p className="mt-3 text-center text-xs text-muted">
              {figures.treasuryPurchases > 0 && (
                <>
                  {mt.treasuryPurchases}: <Amount p={figures.treasuryPurchases} lang={lang} />.{" "}
                </>
              )}
              {figures.feeEgp > 0 && fmt(mt.feesNote, { fees: formatMoney(figures.feeEgp / 100, "EGP", lang) })}
            </p>
          )}
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
            {closed ? (
              <>
                <Badge tone="good">
                  <Lock size={12} aria-hidden className="me-1 inline" />
                  {mt.closed}
                </Badge>
                <Link href={`/money/close/${m}`} className="text-sm font-semibold text-blue-tint">
                  {mt.links.closes}
                </Link>
              </>
            ) : ended ? (
              <>
                <p className="text-xs text-muted">{mt.closeHint}</p>
                <Link href={`/money/close/${m}`} className="shrink-0 rounded-full bg-blue px-4 py-2.5 text-sm font-bold text-paper">
                  {fmt(mt.closeNow, { month: formatMonth(m, lang) })}
                </Link>
              </>
            ) : (
              <Badge tone="info">{mt.open}</Badge>
            )}
          </div>
          {closed && <p className="mt-2 text-xs text-muted">{mt.lockedHint}</p>}
        </Card>

        <nav className="grid grid-cols-4 gap-2" aria-label={mt.title}>
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex h-16 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-0.5 text-center text-[11px] leading-tight font-semibold">
              <Icon size={18} aria-hidden className="text-blue-tint" />
              {label}
            </Link>
          ))}
        </nav>

        <Card>
          <SectionTitle action={<Link href="/money/wallets" className="text-xs font-semibold text-blue-tint">{t.app.seeAll}</Link>}>
            {mt.lists.wallets}
          </SectionTitle>
          {wallets.length === 0 ? (
            <Empty title={mt.wallets.empty} hint={mt.wallets.emptyHint} />
          ) : (
            <div className="divide-y divide-line">
              {wallets.map((w) => (
                <MoneyRow key={w.id} href={`/money/wallets/${w.id}`} title={walletLabel(w)} sub={w.holder?.name ?? mt.wallets.company} amount={<Amount p={w.balance} currency={w.currency} lang={lang} tone />} />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle>{mt.lists.payments}</SectionTitle>
          {payments.length === 0 ? (
            <Empty title={mt.noPayments} />
          ) : (
            <div className="divide-y divide-line">
              {payments.map((p) => (
                <MoneyRow
                  key={p.id}
                  href={`/money/payments/${p.id}`}
                  title={p.client.name}
                  sub={`${formatDate(p.receivedAt, lang)} · ${walletLabel(p.wallet)}`}
                  amount={<span className="text-green-tint"><Amount p={pi(p.amount)} currency={p.currency} lang={lang} /></span>}
                />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle>{mt.lists.expenses}</SectionTitle>
          {expenses.length === 0 ? (
            <Empty title={mt.noExpenses} />
          ) : (
            <div className="divide-y divide-line">
              {expenses.map((e) => (
                <MoneyRow
                  key={e.id}
                  href={`/money/expenses/${e.id}`}
                  title={e.payee ? `${categoryLabel(t, e.category)} · ${e.payee}` : categoryLabel(t, e.category)}
                  sub={[
                    formatDate(e.paidAt, lang),
                    e.paidFromWallet ? walletLabel(e.paidFromWallet) : fmt(mt.expense.personally, { name: e.paidByPartner?.name ?? "" }),
                    e.chargedTo === "treasury" ? mt.links.treasury : null,
                  ].filter(Boolean).join(" · ")}
                  amount={<Amount p={pi(e.amount)} currency={e.currency} lang={lang} />}
                />
              ))}
            </div>
          )}
        </Card>

        {transfers.length > 0 && (
          <Card>
            <SectionTitle>{mt.lists.transfers}</SectionTitle>
            <div className="divide-y divide-line">
              {transfers.map((x) => (
                <MoneyRow
                  key={x.id}
                  href={`/money/transfers/${x.id}`}
                  title={`${walletLabel(x.fromWallet)} → ${walletLabel(x.toWallet)}`}
                  sub={formatDate(x.occurredOn, lang)}
                  amount={<Amount p={pi(x.amount)} currency={x.currency} lang={lang} />}
                />
              ))}
            </div>
          </Card>
        )}
      </div>
      <MoneyBar t={t} m={m} />
    </>
  );
}
