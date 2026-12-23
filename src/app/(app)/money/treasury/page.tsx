import type { Metadata } from "next";
import Link from "next/link";
import { HandCoins, PiggyBank, SlidersHorizontal } from "lucide-react";
import { Amount, MoneyRow } from "@/components/money";
import { SmartForm } from "@/components/smart-form";
import { Card, Empty, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { withCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { formLabels, moneyNote } from "@/lib/fields";
import { fmt, formatDate, parseDay, todayCairo } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { currentMonth, latestFx, partnerPositions, pi, treasuryBalance, treasuryPctOn } from "@/lib/money";
import { saveFxRate, saveTreasuryPct } from "@/lib/money-actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.treasury.title };
}

export default async function TreasuryPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const me = await requirePartner();
  const { t: base, lang } = await getI18n();
  const t = await withCategories(base, lang);
  const noteText = (n: string | null) => moneyNote(t, n);
  const tt = t.money.treasury;
  const [balance, pct, fx, partners, moves] = await Promise.all([
    treasuryBalance(),
    treasuryPctOn(parseDay(todayCairo())),
    latestFx(),
    partnerPositions(),
    db.treasuryMove.findMany({
      where: { NOT: { amountEgp: 0 } },
      include: { partner: { select: { name: true } } },
      orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
  ]);
  const loans = partners.filter((p) => p.id === me.id && p.owesTreasury > 0);
  const actions = [
    { href: "/money/treasury/loan", label: tt.loan, icon: HandCoins },
    { href: "/money/treasury/adjust?kind=opening", label: tt.opening, icon: PiggyBank },
    { href: "/money/treasury/adjust", label: tt.adjust, icon: SlidersHorizontal },
  ];
  const labels = formLabels(t);

  return (
    <>
      <PageHeader title={tt.title} subtitle={tt.subtitle} back={{ href: "/money", label: t.money.title }} />
      <div className="space-y-4 px-5">
        {done === "pct" && <Notice>{tt.pctSaved}</Notice>}
        {done === "fx" && <Notice>{tt.fxSaved}</Notice>}

        <Card>
          <p className="text-sm text-muted">{tt.balance}</p>
          <p className="mt-1 text-2xl font-bold"><Amount p={balance} lang={lang} tone /></p>
          <p className="mt-2 text-sm text-muted">{fmt(tt.pctNow, { pct })}</p>
        </Card>

        <div className="grid grid-cols-3 gap-2">
          {actions.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-1 text-center text-xs font-semibold">
              <Icon size={20} aria-hidden className="text-blue-tint" />
              {label}
            </Link>
          ))}
        </div>

        {loans.length > 0 && (
          <Card>
            <SectionTitle>{tt.loans}</SectionTitle>
            <div className="divide-y divide-line">
              {loans.map((p) => (
                <MoneyRow key={p.id} href={`/money/partners/${p.id}`} title={p.name} sub={tt.loanHint} amount={<Amount p={p.owesTreasury} lang={lang} />} />
              ))}
            </div>
          </Card>
        )}

        <Card>
          <SectionTitle>{tt.changePct}</SectionTitle>
          <SmartForm edit
            action={saveTreasuryPct}
            fields={[
              { name: "pct", label: tt.pctField, type: "money", half: true, defaultValue: String(pct), hint: tt.pctHint },
              { name: "fromMonth", label: tt.fromMonth, type: "text", half: true, ltr: true, defaultValue: currentMonth() },
            ]}
            submitLabel={t.app.save}
            labels={labels}
          />
        </Card>

        <Card>
          <SectionTitle>{tt.fx}</SectionTitle>
          <p className="mb-4 text-sm text-muted">
            {fx ? fmt(tt.fxLatest, { rate: fx.rate, date: formatDate(fx.date, lang) }) : tt.fxNone}
          </p>
          <SmartForm
            action={saveFxRate}
            fields={[
              { name: "usdEgp", label: tt.fxFields.usdEgp, type: "rate", half: true, placeholder: "50.75" },
              { name: "date", label: tt.fxFields.date, type: "date", half: true, defaultValue: todayCairo() },
            ]}
            submitLabel={tt.fxSave}
            labels={labels}
          />
        </Card>

        <Card>
          <SectionTitle>{tt.moves}</SectionTitle>
          {moves.length === 0 ? (
            <Empty title={tt.noMoves} />
          ) : (
            <div className="divide-y divide-line">
              {moves.map((mv) => {
                // The treasury is shared, so every move shows; whose loan it is stays private.
                const other = !!mv.partnerId && mv.partnerId !== me.id;
                return (
                <MoneyRow
                  key={mv.id}
                  href={other ? undefined : mv.payoutId ? `/money/payouts/${mv.payoutId}` : mv.expenseId ? `/money/expenses/${mv.expenseId}` : undefined}
                  title={mv.partner ? `${t.enums.treasuryKind[mv.kind]} · ${other ? t.money.partners.another : mv.partner.name}` : t.enums.treasuryKind[mv.kind]}
                  sub={[formatDate(mv.occurredOn, lang), other ? null : noteText(mv.note)].filter(Boolean).join(" · ")}
                  amount={<span className={pi(mv.amountEgp) >= 0 ? "text-green-tint" : ""}><Amount p={pi(mv.amountEgp)} lang={lang} /></span>}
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
