import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { DeleteButton } from "@/components/money";
import { SmartForm } from "@/components/smart-form";
import { Notice, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { formLabels, paymentFields } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { isLocked, monthOf } from "@/lib/money";
import { savePayment } from "@/lib/money-actions";
import { activeWallets, clientOptions, cycleOptions, engagementOptions, invoiceOptions } from "@/lib/money-data";
import { FileText } from "lucide-react";
import { SecondaryLink } from "@/components/ui";

export default async function EditPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { t, lang } = await getI18n();
  const p = await db.payment.findUnique({ where: { id }, include: { wallet: true } }).catch(() => null);
  if (!p || p.deletedAt) notFound();
  const back = `/money?m=${monthOf(p.receivedAt)}`;
  const [wallets, clients, engagements, cycles, invoices, locked] = await Promise.all([
    activeWallets(),
    clientOptions(),
    engagementOptions(p.clientId),
    cycleOptions(lang, p.renewalCycleId),
    invoiceOptions(p.clientId, p.invoiceId),
    isLocked(p.receivedAt),
  ]);
  // keep an inactive wallet selectable for an old row
  if (!wallets.some((w) => w.id === p.walletId)) wallets.push(p.wallet);

  return (
    <>
      <PageHeader title={t.money.payment.edit} back={{ href: back, label: t.money.title }} />
      <div className="space-y-4 px-5">
        {locked && <Notice>{t.money.lockedHint}</Notice>}
        <div className="flex">
          <SecondaryLink href={`/api/pdf/receipt/${id}`} external>
            <FileText size={16} aria-hidden />
            {t.receipts.open}
          </SecondaryLink>
        </div>
        <SmartForm edit action={savePayment.bind(null, id)} fields={paymentFields(t, { clients, engagements, cycles, invoices, wallets, back }, p)} submitLabel={t.app.save} labels={formLabels(t)} cancelHref={back} />
        {!locked && <DeleteButton kind="payment" id={id} back={back} label={t.money.delete} />}
      </div>
    </>
  );
}
