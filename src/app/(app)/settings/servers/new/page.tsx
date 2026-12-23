import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveServer } from "@/lib/actions";
import { formLabels, serverFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";

export default async function NewServerPage() {
  await requirePartner();
  const t = await getDict();
  return (
    <>
      <PageHeader title={t.servers.new} back={{ href: "/settings/servers", label: t.servers.title }} />
      <div className="px-5">
        <SmartForm
          action={saveServer.bind(null, null)}
          fields={serverFields(t)}
          submitLabel={t.servers.new}
          labels={formLabels(t)}
          cancelHref="/settings/servers"
        />
      </div>
    </>
  );
}
