import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/money";
import { SmartForm } from "@/components/smart-form";
import { Notice, PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { formLabels, payoutFields } from "@/lib/fields";
import { getDict } from "@/lib/i18n";
import { isLocked } from "@/lib/money";
import { savePayout, saveTreasuryLoan } from "@/lib/money-actions";
import { activeWallets } from "@/lib/money-data";

/** Edits a payout, a deposit, or a treasury loan (a payout linked to a treasury move). */
export default async function EditPayoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getDict();
  const p = await db.payout.findUnique({ where: { id }, include: { wallet: true, treasuryMove: true } }).catch(() => null);
  const me = await requirePartner();
  if (!p || p.deletedAt || p.partnerId !== me.id) notFound();
  const loan = !!p.treasuryMove;
  const back = loan ? "/money/treasury" : `/money/partners/${p.partnerId}`;
  const [wallets, locked] = await Promise.all([activeWallets(), isLocked(p.occurredOn)]);
  if (!wallets.some((w) => w.id === p.walletId)) wallets.push(p.wallet);
  const title = loan ? t.money.payouts.editLoan : p.direction === "out" ? t.money.payouts.editOut : t.money.payouts.editIn;
  return (
    <>
      <PageHeader title={title} back={{ href: back, label: loan ? t.money.treasury.title : t.money.partners.title }} />
      <div className="space-y-4 px-5">
        {locked && <Notice>{t.money.lockedHint}</Notice>}
        <SmartForm edit
          action={(loan ? saveTreasuryLoan : savePayout).bind(null, id)}
          fields={payoutFields(t, { partnerId: me.id, wallets, direction: p.direction, loan, back }, p)}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={back}
        />
        {!locked && <DeleteButton kind="payout" id={id} back={back} label={t.money.delete} />}
      </div>
    </>
  );
}
