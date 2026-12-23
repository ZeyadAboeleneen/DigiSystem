import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveClient } from "@/lib/actions";
import { clientFields, formLabels } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).clients.new };
}

export default async function NewClientPage() {
  await requirePartner();
  const t = await getDict();
  return (
    <>
      <PageHeader title={t.clients.new} back={{ href: "/clients", label: t.clients.title }} />
      <div className="px-5">
        <SmartForm
          action={saveClient.bind(null, null)}
          fields={clientFields(t)}
          submitLabel={t.clients.new}
          labels={formLabels(t)}
          cancelHref="/clients"
        />
      </div>
    </>
  );
}
