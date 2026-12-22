import type { Metadata } from "next";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { formLabels, payoutFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { savePayout } from "@/lib/money-actions";
import { activeWallets } from "@/lib/money-data";
import { NoWallets } from "../../no-wallets";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).money.payouts.newOut };
}

export default async function NewPayoutPage({ searchParams }: { searchParams: Promise<{ direction?: string }> }) {
  const sp = await searchParams;
  const t = await getDict();
  const direction = sp.direction === "in" ? "in" : "out";
  const me = await requirePartner();
  const wallets = await activeWallets();
  const back = `/money/partners/${me.id}`;
  const title = direction === "out" ? t.money.payouts.newOut : t.money.payouts.newIn;
  return (
    <>
      <PageHeader title={title} back={{ href: back, label: t.money.partners.title }} />
      {wallets.length === 0 ? (
        <NoWallets t={t} />
      ) : (
        <div className="px-5">
          <SmartForm action={savePayout.bind(null, null)} fields={payoutFields(t, { partnerId: me.id, wallets, direction, back })} submitLabel={title} labels={formLabels(t)} cancelHref={back} />
        </div>
      )}
    </>
  );
}
