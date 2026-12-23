import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveAsset } from "@/lib/actions";
import { db } from "@/lib/db";
import { assetFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export default async function NewAssetPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const client = await db.client
    .findUnique({ where: { id }, include: { engagements: { orderBy: { occurredOn: "desc" } } } })
    .catch(() => null);
  if (!client) notFound();
  const servers = await db.server.findMany({ orderBy: { name: "asc" } });
  const back = `/clients/${id}?tab=assets`;

  return (
    <>
      <PageHeader title={t.assets.new} back={{ href: back, label: client.name }} />
      <div className="px-5">
        <SmartForm
          action={saveAsset.bind(null, id, null)}
          fields={assetFields(
            t,
            client.engagements.map((e) => ({ value: e.id, label: e.title })),
            servers.map((s) => ({ value: s.id, label: s.name })),
          )}
          submitLabel={t.assets.new}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
