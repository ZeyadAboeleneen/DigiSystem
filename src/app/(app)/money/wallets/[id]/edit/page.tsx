import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { formLabels, walletFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { saveWallet } from "@/lib/money-actions";
import { partnerOptions } from "@/lib/money-data";

export default async function EditWalletPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const t = await getDict();
  const wallet = await db.wallet.findUnique({ where: { id } }).catch(() => null);
  if (!wallet) notFound();
  return (
    <>
      <PageHeader title={t.money.wallets.edit} back={{ href: `/money/wallets/${id}`, label: wallet.name }} />
      <div className="px-5">
        <SmartForm edit action={saveWallet.bind(null, id)} fields={walletFields(t, await partnerOptions(), wallet)} submitLabel={t.app.save} labels={formLabels(t)} cancelHref={`/money/wallets/${id}`} />
      </div>
    </>
  );
}
