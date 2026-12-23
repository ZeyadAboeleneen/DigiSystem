import { notFound, redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveEngagement } from "@/lib/actions";
import { db } from "@/lib/db";
import { engagementFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export default async function EditEngagementPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const e = await db.engagement.findUnique({ where: { id }, include: { client: true } }).catch(() => null);
  if (!e) notFound();
  if (e.status === "lead" || e.status === "offer_sent" || e.status === "lost") redirect(`/offers/${id}`);
  const back = `/clients/${e.clientId}?tab=work`;

  return (
    <>
      <PageHeader title={t.engagements.edit} back={{ href: back, label: e.client.name }} />
      <div className="px-5">
        <SmartForm edit
          action={saveEngagement.bind(null, e.clientId, id)}
          fields={engagementFields(t, e)}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
