import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { formLabels, quickSaleFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { quickSale } from "@/lib/money-actions";
import { activeWallets, clientOptions } from "@/lib/money-data";
import { NoWallets } from "../no-wallets";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).money.quick.title };
}

export default async function QuickSalePage() {
  await requirePartner();
  const t = await getDict();
  const [wallets, clients] = await Promise.all([activeWallets(), clientOptions()]);
  return (
    <>
      <PageHeader title={t.money.quick.title} subtitle={t.money.quick.subtitle} back={{ href: "/", label: t.nav.home }} />
      {wallets.length === 0 ? (
        <NoWallets t={t} />
      ) : (
        <div className="px-5">
          <SmartForm action={quickSale} fields={quickSaleFields(t, clients, wallets)} submitLabel={t.money.quick.submit} labels={formLabels(t)} cancelHref="/" />
        </div>
      )}
    </>
  );
}
