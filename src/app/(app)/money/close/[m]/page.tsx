import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Lock } from "lucide-react";
import { Amount } from "@/components/money";
import { Badge, Card, Notice, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmt, formatDate, formatMoment, formatMonth, formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { currentMonth, isMonthKey, isSplitMode, planClose } from "@/lib/money";
import { closeMonth, reopenMonth } from "@/lib/money-actions";
import { ConfirmClose, ReopenForm } from "./close-forms";

export async function generateMetadata({ params }: { params: Promise<{ m: string }> }): Promise<Metadata> {
  const { t, lang } = await getI18n();
  const { m } = await params;
  return { title: isMonthKey(m) ? `${t.money.close.title} · ${formatMonth(m, lang)}` : t.money.close.title };
}

const row = "flex items-center justify-between gap-4 py-2";

export default async function ClosePage({
  params,
  searchParams,
}: {
  params: Promise<{ m: string }>;
  searchParams: Promise<{ split?: string; pct?: string; cover?: string; neg?: string; done?: string }>;
}) {
  const { m } = await params;
  if (!isMonthKey(m) || m > currentMonth()) notFound();
  const sp = await searchParams;
  const me = await requirePartner();
  const { t, lang } = await getI18n();
  const ct = t.money.close;
  const month = formatMonth(m, lang);

  const pct = sp.pct !== undefined && sp.pct !== "" ? Number(sp.pct) : undefined;
  const plan = await planClose(m, {
    split: isSplitMode(sp.split) ? sp.split : undefined,
    pct: pct !== undefined && Number.isFinite(pct) ? pct : undefined,
    coverPartnerId: sp.cover || null,
    allowNegativeTreasury: sp.neg === "on",
  });
  const partners = await db.partner.findMany({ where: { activeTo: null }, orderBy: { name: "asc" } });
  // Accounts are private: another partner's share, loan or repayment is never named here.
  // While the month is open, whoever is closing it still sees the lender they just picked.
  const coverName =
    plan.partnerCover > 0 && plan.coverPartnerId
      ? !plan.locked || plan.coverPartnerId === me.id
        ? partners.find((p) => p.id === plan.coverPartnerId)?.name
        : t.money.partners.another
      : undefined;
  const nameOf = (id: string) => (id === me.id ? me.name : t.money.partners.another);
  const myShares = plan.shares.filter((s) => s.partnerId === me.id);
  const closer = plan.locked && plan.existing ? await db.partner.findUnique({ where: { id: plan.existing.closedBy } }) : null;
  const errors = t.errors as Record<string, string>;
  const money = (p: number) => <Amount p={p} lang={lang} tone />;

  return (
    <>
      <PageHeader title={month} subtitle={ct.title} back={{ href: "/money/close", label: ct.title }} />
      <div className="space-y-4 px-5">
        {sp.done === "closed" && <Notice>{fmt(ct.closedDone, { month })}</Notice>}
        {sp.done === "reopened" && <Notice>{fmt(ct.reopened, { month })}</Notice>}
        {!plan.locked && !plan.gate.ok && (
          <Notice>{plan.gate.reason === "too_early" ? ct.tooEarly : fmt(ct.order, { month: formatMonth(plan.gate.month ?? m, lang) })}</Notice>
        )}

        <Card>
          {plan.locked && (
            <div className="mb-3 flex items-center gap-2">
              <Badge tone="good">
                <Lock size={12} aria-hidden className="me-1 inline" />
                {t.money.closed}
              </Badge>
              {closer && plan.existing && (
                <span className="text-xs text-muted">{fmt(ct.closedBy, { name: closer.name, date: formatMoment(plan.existing.closedAt, lang) })}</span>
              )}
            </div>
          )}
          <dl className="divide-y divide-line text-sm">
            <div className={row}><dt className="text-muted">{t.money.revenue}</dt><dd className="font-bold text-green-tint">{money(plan.revenue)}</dd></div>
            <div className={row}><dt className="text-muted">{t.money.expenses}</dt><dd className="font-bold">{money(plan.expenses)}</dd></div>
            <div className={row}><dt className="font-semibold">{t.money.net}</dt><dd className="text-lg font-bold">{money(plan.net)}</dd></div>
          </dl>
          {plan.locked && (
            <div className="mt-3 flex">
              <SecondaryLink href={`/api/pdf/month/${m}`} external>
                <FileText size={16} aria-hidden />
                {t.report.open}
              </SecondaryLink>
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle>{ct.split}</SectionTitle>
          {plan.locked ? (
            <p className="text-sm">{ct.splitMode[plan.split]}</p>
          ) : (
            <>
              <nav aria-label={ct.split} className="grid gap-2 sm:grid-cols-2">
                {(["before", "after"] as const).map((s) => (
                  <Link
                    key={s}
                    href={`?${new URLSearchParams({ split: s, ...(sp.pct ? { pct: sp.pct } : {}) })}`}
                    replace
                    scroll={false}
                    aria-current={plan.split === s ? "true" : undefined}
                    className={`flex min-h-12 items-center justify-center rounded-2xl border px-4 py-2 text-center text-sm font-bold ${plan.split === s ? "border-blue-tint bg-blue text-white" : "border-line bg-surface-2"}`}
                  >
                    {ct.splitMode[s]}
                  </Link>
                ))}
              </nav>
              <p className="mt-2 text-xs text-muted">{ct.splitHint[plan.split]}</p>
            </>
          )}
        </Card>

        {plan.repayments.length > 0 && (
          <Card>
            <SectionTitle>{ct.repay}</SectionTitle>
            <dl className="divide-y divide-line text-sm">
              {plan.repayments.map((r) => (
                <div key={r.partnerId} className={row}><dt>{fmt(ct.repayLine, { name: nameOf(r.partnerId) })}</dt><dd className="font-bold">{money(r.amount)}</dd></div>
              ))}
            </dl>
          </Card>
        )}

        {(plan.split === "after" || plan.deficit === 0) && (
          <Card>
            <dl className="divide-y divide-line text-sm">
              <div className={row}><dt className="text-muted">{plan.split === "after" ? ct.companyShare : ct.treasuryCut} ({plan.pct}%)</dt><dd className="font-bold">{money(plan.companyShare)}</dd></div>
              {plan.split === "after" && (
                <>
                  <div className={row}><dt className="text-muted">{ct.expensesOut}</dt><dd className="font-bold">{money(-plan.expenses)}</dd></div>
                  <div className={row}><dt className="text-muted">{ct.companyKeeps}</dt><dd className="font-bold">{money(plan.companyShare - plan.expenses)}</dd></div>
                </>
              )}
              <div className={row}><dt className="text-muted">{ct.distributable}</dt><dd className="font-bold">{money(plan.distributable)}</dd></div>
            </dl>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-xs text-muted">
                  <th className="py-1 pe-2 text-start font-normal" />
                  <th className="py-1 ps-2 text-end font-normal">{ct.share}</th>
                  <th className="py-1 ps-2 text-end font-normal">{ct.deduction}</th>
                  <th className="py-1 ps-2 text-end font-normal">{ct.gets}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {myShares.map((s) => (
                  <tr key={s.partnerId}>
                    <td className="py-2 pe-2 font-semibold">{s.name}</td>
                    <td className="whitespace-nowrap py-2 ps-2 text-end">{money(s.share)}</td>
                    <td className="whitespace-nowrap py-2 ps-2 text-end text-warn">{s.deduction ? money(-s.deduction) : t.app.none}</td>
                    <td className="whitespace-nowrap py-2 ps-2 text-end font-bold">{money(s.share - s.deduction)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">{ct.onlyYours}</p>
            {plan.leftover > 0 && <p className="mt-2 text-xs text-muted">{ct.leftover}</p>}
          </Card>
        )}
        {plan.deficit > 0 && (
          <Card>
            <p className="font-bold text-danger">{fmt(plan.split === "after" ? ct.shareShort : ct.deficit, { amount: formatMoney(plan.deficit / 100, "EGP", lang) })}</p>
            <dl className="mt-2 divide-y divide-line text-sm">
              <div className={row}><dt className="text-muted">{t.money.treasury.balance}</dt><dd>{money(plan.treasury)}</dd></div>
              <div className={row}><dt className="text-muted">{ct.treasuryCovers}</dt><dd className="font-bold">{money(plan.treasuryCover)}</dd></div>
              <div className={row}><dt className="text-muted">{coverName ? fmt(ct.partnerLends, { name: coverName }) : ct.partnerCovers}</dt><dd className="font-bold text-warn">{money(plan.partnerCover)}</dd></div>
            </dl>
          </Card>
        )}

        {!plan.locked && (
          <Card>
            <form method="get" className="space-y-4">
              <input type="hidden" name="split" value={plan.split} />
              <div>
                <label htmlFor="pct" className="mb-1.5 block text-sm font-semibold">{ct.pct}</label>
                <p className="mb-1.5 text-xs text-muted">{fmt(ct.pctHint, { pct: plan.defaultPct })}</p>
                <input id="pct" name="pct" inputMode="decimal" defaultValue={String(plan.pct)} className="h-12 w-full rounded-2xl border border-line bg-surface-2 px-4 text-base focus:border-blue-tint focus:outline-none" />
              </div>
              {plan.deficit > 0 && (
                <>
                  <div>
                    <label htmlFor="cover" className="mb-1.5 block text-sm font-semibold">{ct.coverWho}</label>
                    <p className="mb-1.5 text-xs text-muted">{ct.coverHint}</p>
                    <select id="cover" name="cover" defaultValue={plan.coverPartnerId ?? ""} className="h-12 w-full appearance-none rounded-2xl border border-line bg-surface-2 px-4 text-base">
                      <option value="">—</option>
                      {partners.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" name="neg" defaultChecked={sp.neg === "on"} className="h-5 w-5 accent-blue" />
                    {ct.allowNegative}
                  </label>
                </>
              )}
              <button type="submit" className="h-12 w-full rounded-2xl border border-line text-sm font-bold">{ct.recalc}</button>
            </form>
          </Card>
        )}

        <Card>
          <SectionTitle>{ct.upcoming}</SectionTitle>
          <p className="text-lg font-bold">
            {[
              plan.upcoming.EGP ? formatMoney(plan.upcoming.EGP / 100, "EGP", lang) : null,
              plan.upcoming.USD ? formatMoney(plan.upcoming.USD / 100, "USD", lang) : null,
            ].filter(Boolean).join(" + ") || t.app.none}
          </p>
          <p className="mt-1 text-xs text-muted">{ct.upcomingHint}</p>
          {plan.upcomingCycles.length > 0 && (
            <ul className="mt-3 divide-y divide-line text-sm">
              {plan.upcomingCycles.map((c) => (
                <li key={c.id} className="flex justify-between gap-3 py-2">
                  <span className="truncate">{c.renewal.name} · {formatDate(c.dueAt, lang)}</span>
                  <span className="shrink-0">{formatMoney(Number(c.renewal.costAmount.toString()), c.renewal.costCurrency, lang)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {plan.locked ? (
          <Card>
            <ReopenForm
              action={reopenMonth.bind(null, m)}
              label={ct.reopen}
              reasonLabel={ct.reopenReason}
              hint={ct.reopenHint}
              pendingLabel={t.app.saving}
              errors={errors}
            />
          </Card>
        ) : (
          <div className="space-y-2 pb-4">
            <p className="text-xs text-muted">{ct.confirmHint}</p>
            <ConfirmClose
              action={closeMonth.bind(null, m)}
              hidden={{
                split: plan.split,
                pct: String(plan.pct),
                coverPartnerId: plan.coverPartnerId ?? "",
                ...(sp.neg === "on" ? { allowNegativeTreasury: "on" } : {}),
              }}
              label={fmt(ct.confirm, { month })}
              pendingLabel={t.app.saving}
              errors={errors}
              disabled={!plan.canConfirm}
            />
          </div>
        )}
      </div>
    </>
  );
}
