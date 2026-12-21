import { notFound } from "next/navigation";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { adjustmentFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { saveAdjustment } from "@/lib/money-actions";

export default async function PartnerAdjustPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getDict();
  const p = await db.partner.findUnique({ where: { id } }).catch(() => null);
  if (!p) notFound();
  return (
    <>
      <PageHeader title={`${t.money.partners.adjust} · ${p.name}`} back={{ href: `/money/partners/${id}`, label: p.name }} />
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
