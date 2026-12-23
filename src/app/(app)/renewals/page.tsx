import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { RenewalCard } from "@/components/renewal-card";
import { RenewedNotice } from "@/components/renewed-notice";
import { Empty, PageHeader, PrimaryLink } from "@/components/ui";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { alertDays } from "@/lib/renewals";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.renewals.title };
}

export default async function RenewalsPage({ searchParams }: { searchParams: Promise<{ renewed?: string; next?: string }> }) {
  await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const days = await alertDays();
  const renewals = await db.renewal.findMany({
    include: {
      client: { select: { id: true, name: true } },
      cycles: { where: { status: { in: ["upcoming", "due", "paid_cost", "collected"] } }, orderBy: { dueAt: "asc" }, take: 1 },
    },
  });
  // Soonest first; stopped renewals last.
  const sorted = renewals
    .map((r) => ({ ...r, dueAt: r.cycles[0]?.dueAt ?? null }))
    .sort((a, b) => Number(b.active) - Number(a.active) || (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity));

  return (
    <>
      <PageHeader
        title={t.renewals.title}
        back={{ href: "/", label: t.nav.home }}
        action={
          <PrimaryLink href="/renewals/new">
            <Plus size={18} aria-hidden />
            {t.renewals.new}
          </PrimaryLink>
        }
      />
      <div className="space-y-3 px-5">
        <RenewedNotice renewalId={sp.renewed} next={sp.next} back="/renewals" t={t} lang={lang} />
        {sorted.length === 0 ? (
          <Empty title={t.renewals.empty} hint={t.renewals.emptyHint} />
        ) : (
          sorted.map((r) => <RenewalCard key={r.id} r={r} t={t} lang={lang} alertDays={days} back="/renewals" />)
        )}
      </div>
    </>
  );
}
