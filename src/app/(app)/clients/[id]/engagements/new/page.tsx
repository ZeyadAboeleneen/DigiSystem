import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveEngagement } from "@/lib/actions";
import { db } from "@/lib/db";
import { engagementFields, formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { priceInsight } from "@/lib/price-hints";

export default async function NewEngagementPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { t, lang } = await getI18n();
  const client = await db.client.findUnique({ where: { id } }).catch(() => null);
  if (!client) notFound();
  const back = `/clients/${id}?tab=work`;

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
          insight={await priceInsight(t, lang)}
        />
      </div>
    </>
  );
}
