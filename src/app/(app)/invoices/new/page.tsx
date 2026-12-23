import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { InvoiceForm } from "@/components/invoice-form";
import { Empty, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { saveInvoice } from "@/lib/doc-actions";
import { safeBack } from "@/lib/form";
import { parseDay, todayCairo, toDay } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { invoiceFormData } from "../form-data";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.invoices.new };
}

const UUID = /^[0-9a-f-]{36}$/i;

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; engagement?: string; cycle?: string; back?: string }>;
}) {
  await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const back = safeBack(sp.back, "/invoices");

  // A job or a renewal cycle brings its client, currency and a first line with it.
  const engagement = sp.engagement && UUID.test(sp.engagement) ? await db.engagement.findUnique({ where: { id: sp.engagement } }) : null;
  const cycle = sp.cycle && UUID.test(sp.cycle) ? await db.renewalCycle.findUnique({ where: { id: sp.cycle }, include: { renewal: true } }) : null;
  const data = await invoiceFormData(t, lang, cycle?.id);
  if (data.clients.length === 0) {
    return (
      <>
        <PageHeader title={t.invoices.new} back={{ href: back, label: t.app.back }} />
        <div className="px-5">
          <Empty title={t.clients.empty} hint={t.clients.emptyHint} />
        </div>
      </>
    );
  }

  const today = todayCairo();
  const due = parseDay(today);
  due.setUTCDate(due.getUTCDate() + 7);
  const clientId = engagement?.clientId ?? cycle?.renewal.clientId ?? (sp.client && UUID.test(sp.client) ? sp.client : data.clients[0].value);
  const lines = engagement
    ? [{ description: engagement.title, qty: "1", unitPrice: engagement.price.toString() }]
    : cycle
      ? [{ description: cycle.renewal.name, qty: "1", unitPrice: cycle.renewal.clientPrice.toString() }]
      : undefined;

  return (
    <>
      <PageHeader title={t.invoices.new} back={{ href: back, label: t.app.back }} />
      <div className="px-5">
        <InvoiceForm
          action={saveInvoice.bind(null, null)}
          labels={data.labels}
          clients={data.clients}
          engagements={data.engagements}
          cycles={data.cycles}
          lang={lang}
          cancelHref={back}
          defaults={{
            clientId,
            engagementId: engagement?.id ?? "",
            renewalCycleId: cycle?.id ?? "",
            currency: engagement?.currency ?? cycle?.renewal.clientCurrency ?? "EGP",
            issuedAt: today,
            dueAt: toDay(due),
            lines,
          }}
        />
      </div>
    </>
  );
}
