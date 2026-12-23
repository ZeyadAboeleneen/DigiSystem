import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveClient } from "@/lib/actions";
import { db } from "@/lib/db";
import { clientFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const client = await db.client.findUnique({ where: { id } }).catch(() => null);
  if (!client) notFound();

  return (
    <>
      <PageHeader title={t.clients.edit} back={{ href: `/clients/${id}`, label: client.name }} />
      <div className="px-5">
        <SmartForm edit
          action={saveClient.bind(null, id)}
          fields={clientFields(t, client)}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={`/clients/${id}`}
        />
      </div>
    </>
  );
}
