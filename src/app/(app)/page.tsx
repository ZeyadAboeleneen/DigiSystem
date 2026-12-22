import Image from "next/image";
import Link from "next/link";
import { Bell, Receipt, RefreshCw, Settings, Zap } from "lucide-react";
import { db } from "@/lib/db";
import { Amount } from "@/components/money";
import { PasskeyOffer } from "@/components/passkey-buttons";
import { RenewalCard } from "@/components/renewal-card";
import { RenewedNotice } from "@/components/renewed-notice";
import { Card, Empty, Notice, SectionTitle } from "@/components/ui";
import { walletLabel } from "@/lib/fields";
import { requirePartner } from "@/lib/auth";
import { fmt, formatMonth, formatMoney } from "@/lib/format";
import { CountUp } from "@/components/count-up";
import { NodeNetwork } from "@/components/brand-art";
import { getI18n } from "@/lib/i18n";
import { addMonths, cashPosition, closeGate, closeOf, currentMonth, monthFigures } from "@/lib/money";
import { dueSoon } from "@/lib/renewals";

// Home — spec §7: how much we have and where it sits, what's due, and this month at a glance.
export default async function HomePage({ searchParams }: { searchParams: Promise<{ renewed?: string; next?: string }> }) {
  const partner = await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const h = t.home;
  const m = currentMonth();
  const last = addMonths(m, -1);
  const [{ days, cycles }, cash, month, lastMonth, lastClose, lastGate, unread] = await Promise.all([
    dueSoon(8),
    cashPosition(),
    monthFigures(m),
    monthFigures(last),
    closeOf(last),
    closeGate(last),
    db.notification.count({ where: { readAt: null } }),
  ]);
  // Remind to close last month when it had money in it and isn't closed. If an older month with money
  // in it is still open, that one has to be closed first, so the reminder points there instead.
  const closeDue = lastGate.ok
    ? (!lastClose || !!lastClose.reopenedAt) && (lastMonth.revenue !== 0 || lastMonth.expenses !== 0)
      ? last
      : null
    : lastGate.reason === "order" && lastGate.month
      ? lastGate.month
      : null;
  const mine = cash.partners.find((p) => p.id === partner.id);
  const hasWallets = cash.wallets.length > 0;

  return (
    <div className="space-y-5 px-5 pt-5">
      <header className="flex items-center justify-between">
        <Image src="/brand/logo-on-dark.webp" alt="Digitiva" width={480} height={158} priority data-intro-target className="h-auto w-28" />
        <div className="flex items-center gap-2">
          <Link
            href="/notifications"
            className="relative flex h-11 items-center gap-2 rounded-full border border-line px-3.5 text-sm font-semibold text-muted"
          >
            <Bell size={18} aria-hidden />
            {t.notifications.short}
            {unread > 0 && (
              <span className="rounded-full bg-warn px-1.5 text-xs font-bold text-navy">
                {unread}
                <span className="sr-only"> {t.notifications.unread}</span>
              </span>
            )}
          </Link>
          <Link
            href="/settings"
            className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold text-muted"
          >
            <Settings size={18} aria-hidden />
            {t.nav.settings}
          </Link>
        </div>
      </header>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{fmt(h.hello, { name: partner.name })}</p>
        <Link
          href="/divo"
          className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-blue/50 bg-blue/10 ps-1 pe-4 text-sm font-bold"
        >
          <Image src="/divo/head.webp" alt="" width={36} height={36} className="h-9 w-9 rounded-full" />
          {t.divo.ask}
        </Link>
      </div>

      <PasskeyOffer
        labels={{
          offerTitle: t.passkeys.offerTitle,
          offerText: t.passkeys.offerText,
          turnOn: t.passkeys.turnOn,
          notNow: t.passkeys.notNow,
          added: t.passkeys.added,
          addFailed: t.passkeys.addFailed,
          adding: t.passkeys.adding,
        }}
      />

      <section
        aria-labelledby="cash-title"
        className="relative isolate overflow-hidden rounded-[var(--radius-card)] border border-line bg-linear-to-br from-blue/45 via-surface to-green/30 p-6 shadow-[0_18px_40px_-24px_rgb(17_162_235/0.5)]"
      >
        <NodeNetwork className="absolute -end-8 -top-6 -z-10 w-60 opacity-35" delay="calc(var(--intro-delay) + 0.3s)" />
        <h1 id="cash-title" className="text-sm font-semibold text-paper/80">
          {h.cashTitle}
        </h1>
        {hasWallets ? (
          <>
            <p className="mt-2 text-4xl font-bold tracking-tight">
              <span className={cash.total < 0 ? "text-danger" : undefined}>
                <CountUp value={cash.total / 100} currency="EGP" lang={lang} />
              </span>
            </p>
            {cash.byCurrency.USD !== 0 && (
              <p className="mt-1 text-xs text-paper/70">
                {formatMoney(cash.byCurrency.EGP / 100, "EGP", lang)} + {formatMoney(cash.byCurrency.USD / 100, "USD", lang)}
              </p>
            )}
            {cash.usdUnpriced && <p className="mt-1 text-xs text-warn">{h.usdUnpriced}</p>}
          </>
        ) : (
          <>
            <p className="mt-2 text-4xl font-bold tracking-tight">{t.app.none}</p>
            <p className="mt-2 text-xs text-paper/70">{h.cashEmpty}</p>
            <Link href="/money/wallets/new" className="mt-3 inline-flex h-10 items-center rounded-full bg-paper px-4 text-sm font-bold text-navy">
              {h.addWallets}
            </Link>
          </>
        )}
        <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
          {[
            { label: h.treasury, p: cash.treasury, href: "/money/treasury" },
            { label: h.owedPartners, p: cash.owed, href: "/money/partners" },
            { label: h.free, p: cash.free, href: "/money" },
          ].map((x) => (
            <Link key={x.label} href={x.href} className="rounded-xl bg-navy/50 px-2 py-3 transition active:scale-[0.97] active:bg-navy/70">
              <span className="block text-paper/70">{x.label}</span>
              <span className="mt-1 block text-base font-bold">
                <Amount p={x.p} lang={lang} tone />
              </span>
            </Link>
          ))}
        </div>
        {hasWallets && (
          <ul className="mt-4 space-y-1.5 text-xs">
            {cash.wallets.map((w) => (
              <li key={w.id} className="flex justify-between gap-3">
                <span className="truncate text-paper/70">{walletLabel(w)}</span>
                <span className="font-semibold">
                  <Amount p={w.balance} currency={w.currency} lang={lang} tone />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {mine && (
        <Link
          href={`/money/partners/${partner.id}`}
          className="flex min-h-16 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line/80 bg-surface/90 px-5 py-3 transition active:scale-[0.99]"
        >
          <span>
            <span className="block font-bold">{h.myAccount}</span>
            <span className="block text-xs text-muted">{mine.balance === 0 ? h.mySettled : mine.balance > 0 ? h.myOwed : h.myOwe}</span>
          </span>
          <span className="text-lg font-bold">
            <CountUp value={Math.abs(mine.balance) / 100} currency="EGP" lang={lang} />
          </span>
        </Link>
      )}

      <div className="grid grid-cols-3 gap-3">
        <QuickAction href="/money/quick-sale" icon={<Zap size={22} aria-hidden />} label={h.quickSale} primary />
        <QuickAction href="/money/expenses/new?back=%2F" icon={<Receipt size={22} aria-hidden />} label={h.newExpense} />
        <QuickAction href="/renewals/new" icon={<RefreshCw size={22} aria-hidden />} label={h.newRenewal} />
      </div>

      {closeDue && (
        <Notice
          action={
            <Link href={`/money/close/${closeDue}`} className="h-9 rounded-full px-3 py-2 text-sm font-bold text-blue-tint">
              {h.closeAction}
            </Link>
          }
        >
          {fmt(h.closePrompt, { month: formatMonth(closeDue, lang) })}
        </Notice>
      )}

      <RenewedNotice renewalId={sp.renewed} next={sp.next} back="/" t={t} lang={lang} />

      <Card>
        <SectionTitle
          action={
            <Link href="/renewals" className="text-xs font-semibold text-blue-tint">
              {t.app.seeAll}
            </Link>
          }
        >
          {h.dueSoon}
        </SectionTitle>
        {cycles.length === 0 ? (
          <Empty title={fmt(h.dueSoonEmpty, { days })} hint={h.dueSoonEmptyHint} />
        ) : (
          <div className="space-y-3">
            {cycles.map((c) => (
              <RenewalCard key={c.id} r={{ ...c.renewal, dueAt: c.dueAt }} t={t} lang={lang} alertDays={days} back="/" />
            ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle
          action={
            <Link href="/money" className="text-xs font-semibold text-blue-tint">
              {h.moneyLink}
            </Link>
          }
        >
          {h.thisMonth}
        </SectionTitle>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            { label: h.revenue, p: month.revenue },
            { label: h.expenses, p: month.expenses },
            { label: h.net, p: month.net },
          ].map((x) => (
            <div key={x.label}>
              <dt className="text-xs text-muted">{x.label}</dt>
              <dd className="mt-1 text-lg font-bold">
                <Amount p={x.p} lang={lang} tone />
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}

function QuickAction({
  href,
  icon,
  label,
  primary = false,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex h-24 flex-col items-center justify-center gap-2 rounded-2xl px-1 text-center text-sm font-bold transition active:scale-[0.97] ${
        primary
          ? "bg-green text-navy shadow-[0_10px_26px_-12px_rgb(27_165_86/0.85)]"
          : "border border-line/80 bg-surface/90 text-paper"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}
