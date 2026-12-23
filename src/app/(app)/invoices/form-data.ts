import "server-only";
import type { InvoiceFormLabels } from "@/components/invoice-form";
import type { Dict } from "@/i18n/en";
import { db } from "@/lib/db";
import type { Lang } from "@/lib/format";
import { clientOptions, cycleOptions } from "@/lib/money-data";

/** Everything the invoice form needs: labels in the current language, and the choices. */
export async function invoiceFormData(t: Dict, lang: Lang, includeCycle?: string | null) {
  const i = t.invoices;
  const labels: InvoiceFormLabels = {
    client: i.fields.client,
    engagement: i.fields.engagement,
    cycle: i.fields.cycle,
    currency: i.fields.currency,
    issuedAt: i.fields.issuedAt,
    dueAt: i.fields.dueAt,
    dueHint: i.fields.dueHint,
    note: i.fields.note,
    lines: i.fields.lines,
    description: i.line.description,
    qty: i.line.qty,
    unitPrice: i.line.unitPrice,
    lineTotal: i.line.total,
    addLine: i.line.add,
    removeLine: i.line.remove,
    total: i.total,
    optional: t.app.optional,
    changed: t.app.changed,
    cancel: t.app.cancel,
    saving: t.app.saving,
    submit: i.submit,
  };
  const [clients, engagementRows, cycles] = await Promise.all([
    clientOptions(),
    db.engagement.findMany({ where: { status: { in: ["in_progress", "delivered"] } }, orderBy: { occurredOn: "desc" }, take: 500 }),
    cycleOptions(lang, includeCycle),
  ]);
  const engagements = engagementRows.map((e) => ({
    value: e.id,
    label: e.title,
    clientId: e.clientId,
    price: e.price.toString(),
    currency: e.currency,
  }));
  return { labels, clients, engagements, cycles };
}
