import type { Metadata } from "next";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { formLabels, offerFields } from "@/lib/fields";
import { getDict, getI18n } from "@/lib/i18n";
import { clientOptions } from "@/lib/money-data";
import { saveOffer } from "@/lib/offer-actions";
import { priceInsight } from "@/lib/price-hints";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).offers.new };
}

export default async function NewOfferPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requirePartner();
  const { t, lang } = await getI18n();
  const { client } = await searchParams;
  const [clients, insight] = await Promise.all([clientOptions(), priceInsight(t, lang)]);
  const known = clients.some((c) => c.value === client) ? client : undefined;
  const back = known ? `/clients/${known}?tab=work` : "/offers";
  return (
    <>
      <PageHeader title={t.offers.new} subtitle={t.offers.newHint} back={{ href: back, label: known ? t.clients.title : t.offers.title }} />
      <div className="px-5">
        <SmartForm
          action={saveOffer.bind(null, null)}
          fields={offerFields(t, { clients, clientId: known })}
          submitLabel={t.offers.add}
          labels={formLabels(t)}
          cancelHref={back}
          insight={insight}
        />
      </div>
    </>
  );
}
