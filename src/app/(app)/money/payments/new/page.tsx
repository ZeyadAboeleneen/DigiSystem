import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { formLabels, paymentFields } from "@/lib/fields";
import { safeBack } from "@/lib/form";
import { getI18n } from "@/lib/i18n";
import { savePayment } from "@/lib/money-actions";
import { invoicePaid } from "@/lib/invoices";
import { latestFx, pi } from "@/lib/money";
import { activeWallets, clientOptions, cycleOptions, engagementOptions, invoiceOptions } from "@/lib/money-data";
import { NoWallets } from "../../no-wallets";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.payment.new };
}

const UUID = /^[0-9a-f-]{36}$/i;

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; engagement?: string; cycle?: string; invoice?: string; back?: string }>;
}) {
  await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const back = safeBack(sp.back, "/money");

  // An invoice brings its client, currency and what is still owed on it.
  const invoice =
    sp.invoice && UUID.test(sp.invoice)
      ? await db.invoice.findUnique({ where: { id: sp.invoice }, include: { payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } } } })
      : null;
  // A renewal cycle brings its client, price and currency with it.
  const cycle = sp.cycle && UUID.test(sp.cycle) ? await db.renewalCycle.findUnique({ where: { id: sp.cycle }, include: { renewal: true } }) : null;
  const clientId = invoice?.clientId ?? cycle?.renewal.clientId ?? (sp.client && UUID.test(sp.client) ? sp.client : undefined);
  const engagement = sp.engagement && UUID.test(sp.engagement) ? await db.engagement.findUnique({ where: { id: sp.engagement } }) : null;

  const [wallets, clients, engagements, cycles, invoices, fx] = await Promise.all([
    activeWallets(),
    clientOptions(),
    engagementOptions(clientId),
    cycleOptions(lang, cycle?.id ?? invoice?.renewalCycleId),
    invoiceOptions(clientId, invoice?.id),
    latestFx(),
  ]);
  const invoiceLeft = invoice ? Math.max(0, pi(invoice.total) - invoicePaid(invoice, invoice.payments, fx?.rate ?? null)) : 0;

  const rec = {
    clientId: clientId ?? engagement?.clientId,
    engagementId: engagement?.id ?? invoice?.engagementId,
    renewalCycleId: cycle?.id ?? invoice?.renewalCycleId,
    invoiceId: invoice?.id,
    amount: invoice ? (invoiceLeft / 100).toFixed(2) : cycle ? cycle.renewal.clientPrice : undefined,
    currency: invoice?.currency ?? cycle?.renewal.clientCurrency ?? engagement?.currency,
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
            fields={paymentFields(t, { clients, engagements, cycles, invoices, wallets, back }, rec)}
            submitLabel={t.money.payment.new}
            labels={formLabels(t)}
            cancelHref={back}
          />
        </div>
      )}
    </>
  );
}
