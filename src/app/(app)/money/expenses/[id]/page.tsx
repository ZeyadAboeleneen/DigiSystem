import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { DeleteButton } from "@/components/money";
import { SmartForm } from "@/components/smart-form";
import { Notice, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { expenseFields, formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { isLocked, monthOf } from "@/lib/money";
import { saveExpense } from "@/lib/money-actions";
import { categoryOptions, cycleOptions, serverOptions, sourceOptions } from "@/lib/money-data";

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { t, lang } = await getI18n();
  const e = await db.expense.findUnique({ where: { id }, include: { paidFromWallet: true } }).catch(() => null);
  if (!e || e.deletedAt) notFound();
  const back = `/money?m=${monthOf(e.paidAt)}`;
  const [categories, sources, cycles, servers, locked] = await Promise.all([
    categoryOptions(lang, e.category),
    sourceOptions(t),
    cycleOptions(lang, e.renewalCycleId),
    serverOptions(),
    isLocked(e.paidAt),
  ]);
  if (e.paidFromWallet && !sources.some((s) => s.value === `w:${e.paidFromWallet!.id}`)) {
    sources.push({ value: `w:${e.paidFromWallet.id}`, label: e.paidFromWallet.name });
  }
  return (
    <>
      <PageHeader title={t.money.expense.edit} back={{ href: back, label: t.money.title }} />
      <div className="space-y-4 px-5">
        {locked && <Notice>{t.money.lockedHint}</Notice>}
        <SmartForm edit action={saveExpense.bind(null, id)} fields={expenseFields(t, { categories, sources, cycles, servers, back }, e)} submitLabel={t.app.save} labels={formLabels(t)} cancelHref={back} />
        {!locked && <DeleteButton kind="expense" id={id} back={back} label={t.money.delete} />}
      </div>
    </>
  );
}
