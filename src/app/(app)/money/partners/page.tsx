import type { Metadata } from "next";
import Link from "next/link";
import { Scale } from "lucide-react";
import { Amount, MoneyRow } from "@/components/money";
import { Card, PageHeader } from "@/components/ui";
import { fmt, formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { partnerPositions } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.partners.title };
}

export default async function PartnersPage() {
  const { t, lang } = await getI18n();
  const pt = t.money.partners;
  const partners = await partnerPositions();
  return (
    <>
      <PageHeader title={pt.title} subtitle={pt.subtitle} back={{ href: "/money", label: t.money.title }} />
      <div className="px-5">
        <Card>
          <div className="divide-y divide-line">
            {partners.map((p) => (
              <MoneyRow
                key={p.id}
                href={`/money/partners/${p.id}`}
                title={p.name}
                sub={[
                  p.lentCompany ? `${pt.lentCompany}: ${formatMoney(p.lentCompany / 100, "EGP", lang)}` : p.balance === 0 ? pt.settled : p.balance > 0 ? pt.positive : pt.negative,
                  p.owesTreasury ? `${pt.owesTreasury}: ${formatMoney(p.owesTreasury / 100, "EGP", lang)}` : null,
                ].filter(Boolean).join(" · ")}
                amount={<Amount p={p.balance} lang={lang} tone />}
              />
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">{fmt(pt.balanceHint, {})}</p>
        </Card>
        <Link href="/money/partners/shares" className="mt-4 flex h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-sm font-semibold">
          <Scale className="size-4" aria-hidden />
          {pt.shares}
        </Link>
      </div>
    </>
  );
}
