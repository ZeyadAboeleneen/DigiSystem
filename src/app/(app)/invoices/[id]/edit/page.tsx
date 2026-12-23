import { notFound, redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { InvoiceForm } from "@/components/invoice-form";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { saveInvoice } from "@/lib/doc-actions";
import { toDay } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { invoiceFormData } from "../../form-data";

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { t, lang } = await getI18n();
  const inv = await db.invoice
    .findUnique({ where: { id }, include: { lines: { orderBy: { createdAt: "asc" } }, _count: { select: { payments: true } } } })
    .catch(() => null);
  if (!inv) notFound();
  // Once money is linked (or it's void) the invoice is a record: it isn't edited.
  if (inv.status === "void" || inv._count.payments > 0) redirect(`/invoices/${id}`);
  const data = await invoiceFormData(t, lang, inv.renewalCycleId);
  const back = `/invoices/${id}`;

  return (
    <>
      <PageHeader title={t.invoices.edit} subtitle={inv.number} back={{ href: back, label: t.app.back }} />
      <div className="px-5">
        <InvoiceForm
          edit
          action={saveInvoice.bind(null, id)}
          labels={{ ...data.labels, submit: t.app.save }}
          clients={data.clients}
          engagements={data.engagements}
          cycles={data.cycles}
          lang={lang}
          cancelHref={back}
          defaults={{
            clientId: inv.clientId,
            engagementId: inv.engagementId ?? "",
            renewalCycleId: inv.renewalCycleId ?? "",
            currency: inv.currency,
            issuedAt: toDay(inv.issuedAt),
            dueAt: toDay(inv.dueAt),
            note: inv.note ?? "",
            lines: inv.lines.map((l) => ({ description: l.description, qty: l.qty.toString(), unitPrice: l.unitPrice.toString() })),
          }}
        />
      </div>
    </>
  );
}
