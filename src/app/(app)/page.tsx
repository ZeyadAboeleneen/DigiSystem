import Image from "next/image";
import Link from "next/link";
import { Bell, Receipt, RefreshCw, Settings, Zap } from "lucide-react";
import { db } from "@/lib/db";
import { Amount } from "@/components/money";
import { PasskeyOffer } from "@/components/passkey-buttons";
import { OfferRow } from "@/components/offer-row";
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
import { dueFollowUps } from "@/lib/offers";
import { dueSoon } from "@/lib/renewals";

// Home — spec §7: how much we have and where it sits, what's due, and this month at a glance.
export default async function HomePage({ searchParams }: { searchParams: Promise<{ renewed?: string; next?: string }> }) {
  const partner = await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const h = t.home;
  const m = currentMonth();
  const last = addMonths(m, -1);
  const [{ days, cycles }, cash, month, lastMonth, lastClose, lastGate, unread, followUps] = await Promise.all([
    dueSoon(8),
    cashPosition(),
    monthFigures(m),
    monthFigures(last),
    closeOf(last),
    closeGate(last),
    db.notification.count({ where: { readAt: null } }),
    dueFollowUps(),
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
    <div className="space-y-4 px-5 pt-4">
      <header className="flex items-center justify-between gap-3">
        <Image src="/brand/logo-on-dark.webp" alt="Digitiva" width={480} height={158} priority data-intro-target className="h-auto w-26 shrink-0" />
        {/* Icons only: with words, three buttons don't fit beside the logo on a phone. */}
        <div className="flex items-center gap-2">
          <IconLink href="/divo" label={t.divo.ask}>
            <Image src="/divo/head.webp" alt="" width={36} height={36} className="size-7 rounded-full" />
          </IconLink>
          <IconLink href="/notifications" label={unread > 0 ? `${t.notifications.short}: ${unread} ${t.notifications.unread}` : t.notifications.short}>
            <Bell size={18} aria-hidden />
            {unread > 0 && (
              <span
                aria-hidden
                className="absolute -end-1 -top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-warn px-1 text-[10px] font-bold leading-none text-navy ring-2 ring-navy"
              >
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </IconLink>
          <IconLink href="/settings" label={t.nav.settings}>
            <Settings size={18} aria-hidden />
          </IconLink>
        </div>
      </header>

      <p className="text-sm text-muted">{fmt(h.hello, { name: partner.name })}</p>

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
        className="relative isolate overflow-hidden rounded-[var(--radius-card)] border border-line bg-linear-to-br from-blue/45 via-surface to-green/30 p-4 shadow-[0_18px_40px_-24px_rgb(17_162_235/0.5)]"
      >
        <NodeNetwork className="absolute -end-8 -top-6 -z-10 w-52 opacity-35" delay="calc(var(--intro-delay) + 0.3s)" />
        <h1 id="cash-title" className="text-[13px] font-semibold text-paper/80">
          {h.cashTitle}
        </h1>
        {hasWallets ? (
          <>
            <p className="mt-1 text-3xl font-bold tracking-tight">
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
            <p className="mt-1 text-3xl font-bold tracking-tight">{t.app.none}</p>
            <p className="mt-2 text-xs text-paper/70">{h.cashEmpty}</p>
            <Link href="/money/wallets/new" className="mt-3 inline-flex h-10 items-center rounded-full bg-paper px-4 text-sm font-bold text-navy">
              {h.addWallets}
            </Link>
          </>
        )}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px]">
          {[
            { label: h.treasury, p: cash.treasury, href: "/money/treasury" },
            { label: h.owedPartners, p: cash.owed, href: "/money/partners" },
            { label: h.free, p: cash.free, href: "/money" },
          ].map((x) => (
            <Link key={x.label} href={x.href} className="flex flex-col justify-between rounded-xl bg-navy/50 px-1 py-2.5 transition active:scale-[0.97] active:bg-navy/70">
              <span className="block text-paper/70">{x.label}</span>
              <span className="mt-1 block text-[13px] font-bold">
                <Amount p={x.p} lang={lang} tone />
              </span>
            </Link>
          ))}
        </div>
        {hasWallets && (
          <ul className="mt-3 space-y-1.5 text-xs">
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
          className="flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line/80 bg-surface/90 px-4 py-2.5 transition active:scale-[0.99]"
        >
          <span>
            <span className="block text-sm font-bold">{h.myAccount}</span>
            <span className="block text-xs text-muted">{mine.balance === 0 ? h.mySettled : mine.balance > 0 ? h.myOwed : h.myOwe}</span>
          </span>
          <span className="text-base font-bold">
            <CountUp value={Math.abs(mine.balance) / 100} currency="EGP" lang={lang} />
          </span>
        </Link>
      )}

      <div className="grid grid-cols-3 gap-2">
        <QuickAction href="/money/quick-sale" icon={<Zap size={18} aria-hidden />} label={h.quickSale} primary />
        <QuickAction href="/money/expenses/new?back=%2F" icon={<Receipt size={18} aria-hidden />} label={h.newExpense} />
        <QuickAction href="/renewals/new" icon={<RefreshCw size={18} aria-hidden />} label={h.newRenewal} />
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

      {followUps.length > 0 && (
        <Card>
          <SectionTitle
            action={
              <Link href="/offers" className="text-xs font-semibold text-blue-tint">
                {t.app.seeAll}
              </Link>
            }
          >
            {t.offers.dueTitle}
          </SectionTitle>
          <div className="divide-y divide-line">
            {followUps.slice(0, 5).map((e) => (
              <OfferRow key={e.id} o={e} t={t} lang={lang} />
            ))}
          </div>
        </Card>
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
              <dd className="mt-1 text-[15px] font-bold">
                <Amount p={x.p} lang={lang} tone />
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}

/** A round icon button: 40px to look at, 44px to tap. The label is for screen readers and long-press. */
function IconLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="relative grid size-10 shrink-0 place-items-center rounded-full border border-line/80 bg-surface/80 text-paper/80 transition before:absolute before:-inset-0.5 active:scale-95 active:bg-surface-2"
    >
      {children}
    </Link>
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
      className={`flex h-17 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-center text-xs font-bold transition active:scale-[0.97] ${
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
