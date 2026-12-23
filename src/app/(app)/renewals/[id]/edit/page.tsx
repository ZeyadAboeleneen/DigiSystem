import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveRenewal } from "@/lib/actions";
import { db } from "@/lib/db";
import { formLabels, renewalFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { openCycle } from "@/lib/renewals";
import { renewalChoices } from "../../choices";

export default async function EditRenewalPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const renewal = await db.renewal.findUnique({ where: { id } }).catch(() => null);
  if (!renewal) notFound();
  const [choices, cycle] = await Promise.all([renewalChoices(renewal.engagementId), openCycle(id)]);

  return (
    <>
      <PageHeader title={t.renewals.edit} back={{ href: `/renewals/${id}`, label: renewal.name }} />
      <div className="px-5">
        <SmartForm edit
          action={saveRenewal.bind(null, id)}
          fields={renewalFields(t, choices, { ...renewal, nextDueAt: cycle?.dueAt ?? null })}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={`/renewals/${id}`}
        />
      </div>
    </>
  );
}
