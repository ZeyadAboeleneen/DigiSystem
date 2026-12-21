import { notFound } from "next/navigation";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveEngagement } from "@/lib/actions";
import { db } from "@/lib/db";
import { engagementFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export default async function NewEngagementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getDict();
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
        />
      </div>
    </>
  );
}
