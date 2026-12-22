import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { formLabels, payoutFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { saveTreasuryLoan } from "@/lib/money-actions";
import { activeWallets } from "@/lib/money-data";
import { NoWallets } from "../../no-wallets";

export default async function TreasuryLoanPage() {
  const t = await getDict();
  const [me, wallets] = await Promise.all([requirePartner(), activeWallets()]);
  return (
    <>
      <PageHeader title={t.money.treasury.loan} subtitle={t.money.treasury.loanHint} back={{ href: "/money/treasury", label: t.money.treasury.title }} />
      {wallets.length === 0 ? (
        <NoWallets t={t} />
      ) : (
        <div className="px-5">
          <SmartForm
            action={saveTreasuryLoan.bind(null, null)}
            fields={payoutFields(t, { partnerId: me.id, wallets, direction: "out", loan: true, back: "/money/treasury" })}
            submitLabel={t.money.treasury.loan}
            labels={formLabels(t)}
            cancelHref="/money/treasury"
          />
        </div>
      )}
    </>
  );
}
