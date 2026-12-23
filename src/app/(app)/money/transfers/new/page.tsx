import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { formLabels, transferFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { saveTransfer } from "@/lib/money-actions";
import { activeWallets } from "@/lib/money-data";
import { NoWallets } from "../../no-wallets";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).money.transfer.new };
}

export default async function NewTransferPage() {
  await requirePartner();
  const t = await getDict();
  const wallets = await activeWallets();
  return (
    <>
      <PageHeader title={t.money.transfer.new} back={{ href: "/money", label: t.money.title }} />
      {wallets.length < 2 ? (
        <NoWallets t={t} />
      ) : (
        <div className="px-5">
          <SmartForm action={saveTransfer.bind(null, null)} fields={transferFields(t, wallets)} submitLabel={t.money.transfer.new} labels={formLabels(t)} cancelHref="/money" />
        </div>
      )}
    </>
  );
}
