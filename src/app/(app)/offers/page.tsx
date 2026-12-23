import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { OfferRow } from "@/components/offer-row";
import { Card, Empty, Notice, PageHeader, PrimaryLink, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { daysFromToday } from "@/lib/format";
import { getDict, getI18n } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).offers.title };
}

export default async function OffersPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  await requirePartner();
  const { t, lang } = await getI18n();
  const o = t.offers;
  const { done } = await searchParams;
  const include = { client: { select: { name: true } } } as const;
  const [open, lost] = await Promise.all([
    db.engagement.findMany({
      where: { status: { in: ["lead", "offer_sent"] } },
      include,
      orderBy: [{ followUpAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    }),
    db.engagement.findMany({ where: { status: "lost" }, include, orderBy: { updatedAt: "desc" }, take: 20 }),
  ]);
  const isDue = (e: (typeof open)[number]) => e.followUpAt !== null && daysFromToday(e.followUpAt) <= 0;
  const groups = [
    { key: "due", title: o.dueTitle, rows: open.filter(isDue) },
    { key: "offer_sent", title: t.enums.engagementStatus.offer_sent, rows: open.filter((e) => !isDue(e) && e.status === "offer_sent") },
    { key: "lead", title: t.enums.engagementStatus.lead, rows: open.filter((e) => !isDue(e) && e.status === "lead") },
    { key: "lost", title: t.enums.engagementStatus.lost, rows: lost },
  ].filter((g) => g.rows.length > 0);

  return (
    <>
      <PageHeader
        title={o.title}
        subtitle={o.subtitle}
        back={{ href: "/clients", label: t.clients.title }}
        action={
          <PrimaryLink href="/offers/new">
            <Plus size={18} aria-hidden />
            {o.new}
          </PrimaryLink>
        }
      />
      <div className="space-y-4 px-5">
        {done === "added" && <Notice>{o.added}</Notice>}
        {groups.length === 0 && <Empty title={o.empty} hint={o.emptyHint} />}
        {groups.map((g) => (
          <Card key={g.key}>
            <SectionTitle>{g.title}</SectionTitle>
            <div className="divide-y divide-line">
              {g.rows.map((e) => (
                <OfferRow key={e.id} o={e} t={t} lang={lang} />
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
