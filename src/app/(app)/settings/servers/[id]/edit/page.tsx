import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveServer } from "@/lib/actions";
import { db } from "@/lib/db";
import { formLabels, serverFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export default async function EditServerPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const server = await db.server.findUnique({ where: { id } }).catch(() => null);
  if (!server) notFound();
  return (
    <>
      <PageHeader title={t.servers.edit} back={{ href: `/settings/servers/${id}`, label: server.name }} />
      <div className="px-5">
        <SmartForm edit
          action={saveServer.bind(null, id)}
          fields={serverFields(t, server)}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={`/settings/servers/${id}`}
        />
      </div>
    </>
  );
}
