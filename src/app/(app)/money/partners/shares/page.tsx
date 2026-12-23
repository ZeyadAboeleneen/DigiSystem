import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm, type FieldDef } from "@/components/smart-form";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { formLabels } from "@/lib/fields";
import { fmt, formatDate, formatMonth } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { currentMonth, monthRange, treasuryPctOn, weightsFor } from "@/lib/money";
import { saveShares } from "@/lib/share-actions";
import { shareablePartners, shareMonths } from "@/lib/shares";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.shares.title };
}

const show = (n: number) => String(Number(n.toFixed(2)));

export default async function SharesPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requirePartner();
  const { t, lang } = await getI18n();
  const st = t.money.shares;
  const saved = (await searchParams).saved;
  const now = currentMonth();
  const [months, partners, pct, weights, history] = await Promise.all([
    shareMonths(),
    shareablePartners(),
    treasuryPctOn(monthRange(now).end),
    weightsFor(now),
    db.partnerWeight.findMany({ include: { partner: { select: { name: true } } }, orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }] }),
  ]);
  // Next month's shares are what the form starts from (they include anything already set ahead).
  const first = months.find((m) => m >= now) ?? months[0];
  const [pctFirst, weightsFirst] = await Promise.all([treasuryPctOn(monthRange(first).end), weightsFor(first)]);

  const total = weights.reduce((s, w) => s + w.weight, 0);
  const partnersPct = 100 - pct;

  const fields: FieldDef[] = [
    { name: "month", label: st.month, type: "select", options: months.map((m) => ({ value: m, label: formatMonth(m, lang) })), defaultValue: first },
    { name: "treasuryPct", label: st.treasuryPct, type: "rate", defaultValue: show(pctFirst), ltr: true },
    ...partners.map(
      (p, i): FieldDef => ({
        name: `w_${p.id}`,
        label: fmt(st.weightOf, { name: p.name }),
        type: "rate",
        defaultValue: show(weightsFirst.find((w) => w.id === p.id)?.weight ?? 0),
        ltr: true,
        half: partners.length > 1,
        hint: i === 0 ? st.weightHint : undefined,
      }),
    ),
  ];

  return (
    <>
      <PageHeader title={st.title} subtitle={st.subtitle} back={{ href: "/money/partners", label: t.money.partners.title }} />
      <div className="space-y-6 px-5">
        {saved && <p className="rounded-2xl bg-green/15 px-4 py-3 text-sm text-green" role="status">{fmt(st.saved, { month: formatMonth(saved, lang) })}</p>}

        <Card>
          <h2 className="mb-3 text-sm font-bold">{fmt(st.now, { month: formatMonth(now, lang) })}</h2>
          <div className="divide-y divide-line text-sm">
            <div className="flex justify-between py-2">
              <span>{st.treasury}</span>
              <span className="font-semibold">{fmt(st.ofNet, { pct: show(pct) })}</span>
            </div>
            {weights.map((w) => (
              <div key={w.id} className="flex justify-between py-2">
                <span>
                  {w.name} <span className="text-muted">· {fmt(st.weight, { w: show(w.weight) })}</span>
                </span>
                <span className="font-semibold">{fmt(st.ofNet, { pct: show(total ? (partnersPct * w.weight) / total : 0) })}</span>
              </div>
            ))}
          </div>
        </Card>

        <section>
          <SectionTitle>{st.change}</SectionTitle>
          <p className="mb-3 text-xs text-muted">{st.changeHint}</p>
          <SmartForm edit action={saveShares} fields={fields} submitLabel={st.save} labels={formLabels(t)} cancelHref="/money/partners" />
        </section>

        <section>
          <SectionTitle>{st.history}</SectionTitle>
          <Card>
            <div className="divide-y divide-line text-sm">
              {history
                .filter((h) => !h.effectiveTo || h.effectiveTo > h.effectiveFrom)
                .map((h) => (
                  <div key={h.id} className="flex justify-between py-2">
                    <span>
                      {h.partner.name} <span className="text-muted">· {fmt(st.weight, { w: show(Number(h.weight.toString())) })}</span>
                    </span>
                    <span className="text-muted">
                      {h.effectiveTo
                        ? fmt(st.until, { from: formatDate(h.effectiveFrom, lang), to: formatDate(h.effectiveTo, lang) })
                        : fmt(st.since, { date: formatDate(h.effectiveFrom, lang) })}
                    </span>
                  </div>
                ))}
            </div>
          </Card>
        </section>
      </div>
    </>
  );
}
