import type { Metadata } from "next";
import Link from "next/link";
import { Amount, MoneyRow } from "@/components/money";
import { Card, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { fmt, formatMoney, formatMonth, parseDay, todayCairo, toDay } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { clientOutstanding, currentMonth, isMonthKey, latestFx, monthRange, pi } from "@/lib/money";
import { marginOf } from "@/lib/renewals";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.reports.title };
}

type Period = "month" | "year" | "all" | "custom";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Spec §4.11 — one screen, a period picker, and only numbers that exist. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ p?: string; m?: string; y?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const rt = t.money.reports;
  const today = todayCairo();
  const period: Period = (["month", "year", "all", "custom"] as const).includes(sp.p as Period) ? (sp.p as Period) : "month";
  const m = isMonthKey(sp.m) ? sp.m : currentMonth();
  const y = sp.y && /^\d{4}$/.test(sp.y) ? sp.y : today.slice(0, 4);

  let from = parseDay("2000-01-01");
  let to = parseDay(today);
  let label = rt.period.all;
  if (period === "month") ({ start: from, end: to } = monthRange(m)), (label = formatMonth(m, lang));
  if (period === "year") (from = parseDay(`${y}-01-01`)), (to = parseDay(`${y}-12-31`)), (label = y);
  if (period === "custom") {
    if (sp.from && DAY.test(sp.from)) from = parseDay(sp.from);
    if (sp.to && DAY.test(sp.to)) to = parseDay(sp.to);
    label = `${toDay(from)} → ${toDay(to)}`;
  }
  const range = { gte: from, lte: to };
  const live = { deletedAt: null };

  const [rev, exp, buy, fees, closes, payments, fx, usdRenewals, usdServers] = await Promise.all([
    db.payment.aggregate({ where: { ...live, receivedAt: range }, _sum: { amountEgp: true } }),
    db.expense.aggregate({ where: { ...live, chargedTo: "month", paidAt: range }, _sum: { amountEgp: true } }),
    db.expense.aggregate({ where: { ...live, chargedTo: "treasury", paidAt: range }, _sum: { amountEgp: true } }),
    db.transfer.findMany({ where: { ...live, occurredOn: range, fee: { gt: 0 } }, select: { fee: true, fxRate: true } }),
    db.monthClose.findMany({ where: { month: range, reopenedAt: null }, include: { ledger: { where: { kind: "share" }, include: { partner: { select: { name: true } } } } } }),
    db.payment.findMany({ where: { ...live, receivedAt: range }, include: { client: { select: { id: true, name: true } }, renewalCycle: { include: { renewal: true } } } }),
    latestFx(),
    db.renewal.findMany({ where: { active: true, renewedBy: "digitiva", costCurrency: "USD" }, include: { cycles: { where: { status: { in: ["upcoming", "due", "paid_cost", "collected"] } }, orderBy: { dueAt: "asc" }, take: 1 } } }),
    db.server.findMany({ where: { costCurrency: "USD" } }),
  ]);

  const feeEgp = fees.reduce((s, f) => s + Math.round(pi(f.fee) * Number(f.fxRate.toString())), 0);
  const revenue = pi(rev._sum.amountEgp);
  const expenses = pi(exp._sum.amountEgp) + feeEgp;
  const purchases = pi(buy._sum.amountEgp);

  // Closed months only: shares and the treasury cut exist once a month is closed.
  const cut = closes.reduce((s, c) => s + pi(c.treasuryCutEgp), 0);
  const shortfall = closes.reduce((s, c) => s + pi(c.deficitEgp), 0);
  const distributable = closes.reduce((s, c) => s + pi(c.distributableEgp), 0);
  const perPartner = new Map<string, number>();
  for (const c of closes) for (const l of c.ledger) perPartner.set(l.partner.name, (perPartner.get(l.partner.name) ?? 0) + pi(l.amountEgp));

  // Renewal margin, informational: one per collected cycle, same currency only.
  const margin = { EGP: 0, USD: 0 };
  const seen = new Set<string>();
  for (const p of payments) {
    const cyc = p.renewalCycle;
    if (!cyc || seen.has(cyc.id)) continue;
    seen.add(cyc.id);
    const mg = marginOf(cyc.renewal);
    if (mg) margin[mg.currency as "EGP" | "USD"] += Math.round(mg.amount * 100);
  }

  // Per client: paid in the period, and what they still owe today.
  const paidBy = new Map<string, { name: string; paid: number }>();
  for (const p of payments) {
    const row = paidBy.get(p.client.id) ?? { name: p.client.name, paid: 0 };
    row.paid += pi(p.amountEgp);
    paidBy.set(p.client.id, row);
  }
  const owed = await clientOutstanding([...paidBy.keys()]);
  const clients = [...paidBy.entries()].sort((a, b) => b[1].paid - a[1].paid).slice(0, 30);

  // USD exposure over the next 12 months (spec §4.11).
  const horizon = new Date(parseDay(today).getTime() + 365 * 86_400_000);
  let usd = 0;
  for (const r of usdRenewals) {
    const due = r.cycles[0]?.dueAt;
    if (r.cycle === "monthly") usd += pi(r.costAmount) * 12;
    else if (due && due <= horizon) usd += pi(r.costAmount);
  }
  for (const s of usdServers) usd += pi(s.monthlyCost) * 12;

  const tabs: { p: Period; label: string; href: string }[] = [
    { p: "month", label: rt.period.month, href: `/money/reports?p=month&m=${m}` },
    { p: "year", label: rt.period.year, href: `/money/reports?p=year&y=${y}` },
    { p: "all", label: rt.period.all, href: "/money/reports?p=all" },
    { p: "custom", label: rt.period.custom, href: "/money/reports?p=custom" },
  ];
  const line = "flex items-center justify-between gap-4 py-2";

  return (
    <>
      <PageHeader title={rt.title} subtitle={label} back={{ href: "/money", label: t.money.title }} />
      <div className="space-y-4 px-5">
        <nav className="grid grid-cols-4 gap-1 rounded-2xl bg-surface p-1">
          {tabs.map((x) => (
            <Link key={x.p} href={x.href} aria-current={period === x.p ? "page" : undefined} className={`flex h-10 items-center justify-center rounded-xl text-xs font-semibold ${period === x.p ? "bg-blue text-paper" : "text-muted"}`}>
              {x.label}
            </Link>
          ))}
        </nav>

        {(period === "month" || period === "year" || period === "custom") && (
          <form method="get" className="flex items-end gap-2">
            <input type="hidden" name="p" value={period} />
            {period === "month" && <input type="month" name="m" defaultValue={m} aria-label={rt.period.month} className="h-12 flex-1 rounded-2xl border border-line bg-surface-2 px-4" />}
            {period === "year" && <input name="y" inputMode="numeric" defaultValue={y} aria-label={rt.period.year} className="h-12 flex-1 rounded-2xl border border-line bg-surface-2 px-4" />}
            {period === "custom" && (
              <>
                <label className="flex-1 text-xs text-muted">{rt.from}<input type="date" name="from" defaultValue={toDay(from) === "2000-01-01" ? "" : toDay(from)} className="mt-1 h-12 w-full rounded-2xl border border-line bg-surface-2 px-3 text-paper" /></label>
                <label className="flex-1 text-xs text-muted">{rt.to}<input type="date" name="to" defaultValue={toDay(to)} className="mt-1 h-12 w-full rounded-2xl border border-line bg-surface-2 px-3 text-paper" /></label>
              </>
            )}
            <button type="submit" className="h-12 rounded-2xl bg-blue px-5 text-sm font-bold text-paper">{rt.apply}</button>
          </form>
        )}

        <Card>
          <dl className="divide-y divide-line text-sm">
            <div className={line}><dt className="text-muted">{t.money.revenue}</dt><dd className="font-bold text-green-tint"><Amount p={revenue} lang={lang} /></dd></div>
            <div className={line}><dt className="text-muted">{t.money.expenses}</dt><dd className="font-bold"><Amount p={expenses} lang={lang} /></dd></div>
            <div className={line}><dt className="font-semibold">{t.money.net}</dt><dd className="text-lg font-bold"><Amount p={revenue - expenses} lang={lang} tone /></dd></div>
            <div className={line}><dt className="text-muted">{t.money.treasuryPurchases}</dt><dd><Amount p={purchases} lang={lang} /></dd></div>
          </dl>
        </Card>

        <Card>
          <dl className="divide-y divide-line text-sm">
            <div className={line}><dt className="text-muted">{rt.treasuryCut}</dt><dd className="font-bold"><Amount p={cut} lang={lang} /></dd></div>
            <div className={line}><dt className="text-muted">{rt.distributable}</dt><dd className="font-bold"><Amount p={distributable} lang={lang} /></dd></div>
            {shortfall > 0 && <div className={line}><dt className="text-muted">{rt.shortfall}</dt><dd className="font-bold"><Amount p={-shortfall} lang={lang} tone /></dd></div>}
            {[...perPartner.entries()].map(([name, amount]) => (
              <div key={name} className={line}><dt>{name}</dt><dd><Amount p={amount} lang={lang} /></dd></div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted">{fmt(rt.fromCloses, { n: closes.length })}</p>
        </Card>

        <Card>
          <SectionTitle>{rt.margin}</SectionTitle>
          <p className="text-lg font-bold text-green-tint">
            {[margin.EGP ? formatMoney(margin.EGP / 100, "EGP", lang) : null, margin.USD ? formatMoney(margin.USD / 100, "USD", lang) : null].filter(Boolean).join(" + ") || t.app.none}
          </p>
          <p className="mt-1 text-xs text-muted">{rt.marginHint}</p>
        </Card>

        <Card>
          <SectionTitle>{rt.usdExposure}</SectionTitle>
          <p className="text-lg font-bold">
            {usd ? formatMoney(usd / 100, "USD", lang) : t.app.none}
            {usd > 0 && fx && <span className="ms-2 text-sm font-normal text-muted">≈ {formatMoney(Math.round((usd * fx.rate)) / 100, "EGP", lang)}</span>}
          </p>
          <p className="mt-1 text-xs text-muted">{rt.usdExposureHint}</p>
        </Card>

        <Card>
          <SectionTitle>{rt.clients}</SectionTitle>
          {clients.length === 0 ? (
            <Empty title={rt.none} />
          ) : (
            <div className="divide-y divide-line">
              {clients.map(([id, c]) => {
                const o = owed.get(id);
                const owes = o ? [o.EGP ? formatMoney(o.EGP / 100, "EGP", lang) : null, o.USD ? formatMoney(o.USD / 100, "USD", lang) : null].filter(Boolean).join(" + ") : "";
                return (
                  <MoneyRow key={id} href={`/clients/${id}?tab=money`} title={c.name} sub={owes ? `${rt.outstanding}: ${owes}` : undefined} amount={<Amount p={c.paid} lang={lang} />} />
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
