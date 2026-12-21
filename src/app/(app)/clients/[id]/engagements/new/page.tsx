import { notFound } from "next/navigation";
import { PriceHint } from "@/components/price-hint";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveEngagement } from "@/lib/actions";
import { db } from "@/lib/db";
import { engagementFields, formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { allPriceStats, priceKey } from "@/lib/prices";
import { CURRENCIES, ENGAGEMENT_SIZES, ENGAGEMENT_TYPES } from "@/lib/schemas";

export default async function NewEngagementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t, lang } = await getI18n();
  const client = await db.client.findUnique({ where: { id } }).catch(() => null);
  if (!client) notFound();
  const back = `/clients/${id}?tab=work`;

  // Price intelligence (spec §4.13): one note per type / size / currency, shown as they are chosen.
  const stats = await allPriceStats();
  const items: Record<string, React.ReactNode> = {};
  for (const type of ENGAGEMENT_TYPES)
    for (const size of ["", ...ENGAGEMENT_SIZES])
      for (const currency of CURRENCIES)
        items[priceKey(type, size, currency)] = (
          <PriceHint stats={stats(type, size, currency)} t={t} lang={lang} type={type} size={size} />
        );

  return (
    <>
      <PageHeader title={t.engagements.new} back={{ href: back, label: client.name }} />
      <div className="px-5">
        <SmartForm
          action={saveEngagement.bind(null, id, null)}
          fields={engagementFields(t)}
          submitLabel={t.engagements.new}
          labels={formLabels(t)}
          cancelHref={back}
          insight={{ after: "currency", watch: ["type", "size", "currency"], items }}
        />
      </div>
    </>
  );
}
