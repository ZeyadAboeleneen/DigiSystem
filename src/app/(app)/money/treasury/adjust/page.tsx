import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { adjustmentFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { saveAdjustment } from "@/lib/money-actions";

export default async function TreasuryAdjustPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requirePartner();
  const opening = (await searchParams).kind === "opening";
  const t = await getDict();
  const title = opening ? t.money.treasury.opening : t.money.treasury.adjust;
  return (
    <>
      <PageHeader title={title} back={{ href: "/money/treasury", label: t.money.treasury.title }} />
      <div className="px-5">
        <SmartForm
          action={saveAdjustment.bind(null, opening ? "treasury_opening" : "treasury_adjustment")}
          fields={adjustmentFields(t, null, opening)}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref="/money/treasury"
        />
      </div>
    </>
  );
}
