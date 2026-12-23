import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveAsset } from "@/lib/actions";
import { db } from "@/lib/db";
import { assetFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export default async function EditAssetPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const asset = await db.asset
    .findUnique({ where: { id }, include: { client: { include: { engagements: { orderBy: { occurredOn: "desc" } } } } } })
    .catch(() => null);
  if (!asset) notFound();
  const servers = await db.server.findMany({ orderBy: { name: "asc" } });
  const back = `/clients/${asset.clientId}?tab=assets`;

  return (
    <>
      <PageHeader title={t.assets.edit} back={{ href: back, label: asset.client.name }} />
      <div className="px-5">
        <SmartForm edit
          action={saveAsset.bind(null, asset.clientId, id)}
          fields={assetFields(
            t,
            asset.client.engagements.map((e) => ({ value: e.id, label: e.title })),
            servers.map((s) => ({ value: s.id, label: s.name })),
            asset,
          )}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
