import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveRenewal } from "@/lib/actions";
import { db } from "@/lib/db";
import { formLabels, renewalFields } from "@/lib/fields";
import { fmt } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { renewalChoices } from "../choices";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).renewals.new };
}

export default async function NewRenewalPage({ searchParams }: { searchParams: Promise<{ client?: string; job?: string }> }) {
  await requirePartner();
  const { client, job } = await searchParams;
  const t = await getDict();
  // A subscription for a job brings its client and currency.
  const sold = job ? await db.engagement.findUnique({ where: { id: job }, select: { id: true, clientId: true, currency: true, title: true } }).catch(() => null) : null;
  const choices = await renewalChoices(sold?.id);
  const clientId = choices.clients.some((c) => c.value === (sold?.clientId ?? client)) ? (sold?.clientId ?? client) : undefined;
  const rec = sold
    ? { clientId: sold.clientId, engagementId: sold.id, name: fmt(t.renewals.sub.name, { title: sold.title }), costAmount: "0", costCurrency: sold.currency, clientCurrency: sold.currency }
    : clientId
      ? { clientId }
      : undefined;
  const back = sold ? `/engagements/${sold.id}/edit` : clientId ? `/clients/${clientId}?tab=renewals` : "/renewals";

  return (
    <>
      <PageHeader title={t.renewals.new} back={{ href: back, label: t.renewals.title }} />
      <div className="px-5">
        <SmartForm
          action={saveRenewal.bind(null, null)}
          fields={renewalFields(t, choices, rec)}
          submitLabel={t.renewals.new}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
