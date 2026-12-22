import { notFound } from "next/navigation";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { adjustmentFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { saveAdjustment } from "@/lib/money-actions";

export default async function PartnerAdjustPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getDict();
  const p = await requirePartner();
  if (id !== p.id) notFound();
  return (
    <>
      <PageHeader title={t.money.partners.adjust} back={{ href: `/money/partners/${id}`, label: t.money.partners.title }} />
      <div className="px-5">
        <SmartForm
          action={saveAdjustment.bind(null, "partner_adjustment")}
          fields={adjustmentFields(t, { value: p.id, label: p.name })}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={`/money/partners/${id}`}
        />
      </div>
    </>
  );
}
