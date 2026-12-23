import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { DeleteButton } from "@/components/money";
import { SmartForm } from "@/components/smart-form";
import { Notice, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { formLabels, transferFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { isLocked, monthOf } from "@/lib/money";
import { saveTransfer } from "@/lib/money-actions";
import { activeWallets } from "@/lib/money-data";

export default async function EditTransferPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const x = await db.transfer.findUnique({ where: { id }, include: { fromWallet: true, toWallet: true } }).catch(() => null);
  if (!x || x.deletedAt) notFound();
  const back = `/money?m=${monthOf(x.occurredOn)}`;
  const [wallets, locked] = await Promise.all([activeWallets(), isLocked(x.occurredOn)]);
  for (const w of [x.fromWallet, x.toWallet]) if (!wallets.some((a) => a.id === w.id)) wallets.push(w);
  return (
    <>
      <PageHeader title={t.money.transfer.edit} back={{ href: back, label: t.money.title }} />
      <div className="space-y-4 px-5">
        {locked && <Notice>{t.money.lockedHint}</Notice>}
        <SmartForm edit action={saveTransfer.bind(null, id)} fields={transferFields(t, wallets, x)} submitLabel={t.app.save} labels={formLabels(t)} cancelHref={back} />
        {!locked && <DeleteButton kind="transfer" id={id} back={back} label={t.money.delete} />}
      </div>
    </>
  );
}
