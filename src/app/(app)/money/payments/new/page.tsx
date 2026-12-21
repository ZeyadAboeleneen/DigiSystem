import type { Metadata } from "next";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { formLabels, paymentFields } from "@/lib/fields";
import { safeBack } from "@/lib/form";
import { getI18n } from "@/lib/i18n";
import { savePayment } from "@/lib/money-actions";
import { activeWallets, clientOptions, cycleOptions, engagementOptions } from "@/lib/money-data";
import { NoWallets } from "../../no-wallets";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.payment.new };
}

const UUID = /^[0-9a-f-]{36}$/i;

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; engagement?: string; cycle?: string; back?: string }>;
}) {
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const back = safeBack(sp.back, "/money");

  // A renewal cycle brings its client, price and currency with it.
  const cycle = sp.cycle && UUID.test(sp.cycle) ? await db.renewalCycle.findUnique({ where: { id: sp.cycle }, include: { renewal: true } }) : null;
  const clientId = cycle?.renewal.clientId ?? (sp.client && UUID.test(sp.client) ? sp.client : undefined);
  const engagement = sp.engagement && UUID.test(sp.engagement) ? await db.engagement.findUnique({ where: { id: sp.engagement } }) : null;

  const [wallets, clients, engagements, cycles] = await Promise.all([
    activeWallets(),
    clientOptions(),
    engagementOptions(clientId),
    cycleOptions(lang, cycle?.id),
  ]);

  const rec = {
    clientId: clientId ?? engagement?.clientId,
    engagementId: engagement?.id,
    renewalCycleId: cycle?.id,
    amount: cycle ? cycle.renewal.clientPrice : undefined,
    currency: cycle?.renewal.clientCurrency ?? engagement?.currency,
  };

  return (
    <>
      <PageHeader title={t.money.payment.new} back={{ href: back, label: t.app.back }} />
      {wallets.length === 0 ? (
        <NoWallets t={t} />
      ) : (
        <div className="px-5">
          <SmartForm
            action={savePayment.bind(null, null)}
            fields={paymentFields(t, { clients, engagements, cycles, wallets, back }, rec)}
            submitLabel={t.money.payment.new}
            labels={formLabels(t)}
            cancelHref={back}
          />
        </div>
      )}
    </>
  );
}
