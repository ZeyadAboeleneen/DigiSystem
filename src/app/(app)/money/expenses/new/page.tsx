import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { expenseFields, formLabels } from "@/lib/fields";
import { safeBack } from "@/lib/form";
import { getI18n } from "@/lib/i18n";
import { saveExpense } from "@/lib/money-actions";
import { categoryOptions, cycleOptions, serverOptions, sourceOptions } from "@/lib/money-data";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.expense.new };
}

const UUID = /^[0-9a-f-]{36}$/i;

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ cycle?: string; server?: string; back?: string }> }) {
  await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const back = safeBack(sp.back, "/money");

  // A renewal cycle brings its cost, currency, vendor and a sensible category.
  const cycle = sp.cycle && UUID.test(sp.cycle)
    ? await db.renewalCycle.findUnique({ where: { id: sp.cycle }, include: { renewal: { include: { asset: true } } } })
    : null;
  const r = cycle?.renewal;
  const serverId = r?.serverId ?? (sp.server && UUID.test(sp.server) ? sp.server : undefined);
  const usual = !r ? undefined : r.serverId ? "servers" : r.asset?.kind === "domain" ? "domains" : "subscriptions";

  const [categories, sources, cycles, servers] = await Promise.all([categoryOptions(lang), sourceOptions(t), cycleOptions(lang, cycle?.id), serverOptions()]);
  // A category the partners have hidden is not suggested.
  const category = categories.some((c) => c.value === usual) ? usual : undefined;
  const rec = { category, payee: r?.vendor, amount: r?.costAmount, currency: r?.costCurrency, renewalCycleId: cycle?.id, serverId };

  return (
    <>
      <PageHeader title={t.money.expense.new} back={{ href: back, label: t.app.back }} />
      <div className="px-5">
        <SmartForm
          action={saveExpense.bind(null, null)}
          fields={expenseFields(t, { categories, sources, cycles, servers, back }, rec)}
          submitLabel={t.money.expense.new}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
