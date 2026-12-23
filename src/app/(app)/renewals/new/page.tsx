import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveRenewal } from "@/lib/actions";
import { formLabels, renewalFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { renewalChoices } from "../choices";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).renewals.new };
}

export default async function NewRenewalPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requirePartner();
  const { client } = await searchParams;
  const t = await getDict();
  const choices = await renewalChoices();
  const clientId = choices.clients.some((c) => c.value === client) ? client : undefined;
  const back = clientId ? `/clients/${clientId}?tab=renewals` : "/renewals";

  return (
    <>
      <PageHeader title={t.renewals.new} back={{ href: back, label: t.renewals.title }} />
      <div className="px-5">
        <SmartForm
          action={saveRenewal.bind(null, null)}
          fields={renewalFields(t, choices, clientId ? { clientId } : undefined)}
          submitLabel={t.renewals.new}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
