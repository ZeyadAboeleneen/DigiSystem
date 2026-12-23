import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { formLabels, walletFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { saveWallet } from "@/lib/money-actions";
import { partnerOptions } from "@/lib/money-data";

export default async function NewWalletPage() {
  await requirePartner();
  const t = await getDict();
  return (
    <>
      <PageHeader title={t.money.wallets.new} back={{ href: "/money/wallets", label: t.money.wallets.title }} />
      <div className="px-5">
        <SmartForm action={saveWallet.bind(null, null)} fields={walletFields(t, await partnerOptions())} submitLabel={t.money.wallets.new} labels={formLabels(t)} cancelHref="/money/wallets" />
      </div>
    </>
  );
}
