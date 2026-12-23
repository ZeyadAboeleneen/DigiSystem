import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FileSignature } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { SmartForm, type FieldDef } from "@/components/smart-form";
import { Card, Empty, PageHeader, RowLink, SectionTitle } from "@/components/ui";
import { isAmount, PERIODS } from "@/lib/contract-values";
import { knownValues, templateFieldList } from "@/lib/contracts";
import { db } from "@/lib/db";
import { generateContract } from "@/lib/doc-actions";
import { formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { engagementOptions } from "@/lib/money-data";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.contracts.new };
}

const UUID = /^[0-9a-f-]{36}$/i;

// Step 1: pick a template. Step 2: fill its blanks (pre-filled where the app knows them).
export default async function NewContractPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; template?: string; engagement?: string }>;
}) {
  const me = await requirePartner();
  const sp = await searchParams;
  const { t } = await getI18n();
  const c = t.contracts;
  if (!sp.client || !UUID.test(sp.client)) notFound();
  const client = await db.client.findUnique({ where: { id: sp.client } });
  if (!client) notFound();
  const back = `/clients/${client.id}?tab=docs`;
  const header = <PageHeader title={c.new} subtitle={client.name} back={{ href: back, label: client.name }} />;

  const template = sp.template && UUID.test(sp.template) ? await db.contractTemplate.findUnique({ where: { id: sp.template } }) : null;
  if (!template) {
    const templates = await db.contractTemplate.findMany({ where: { active: true }, orderBy: { name: "asc" } });
    return (
      <>
        {header}
        <div className="px-5">
          <Card>
            <SectionTitle>{c.pickTemplate}</SectionTitle>
            {templates.length === 0 ? (
              <Empty title={c.noTemplates} />
            ) : (
              <div className="divide-y divide-line">
                {templates.map((tpl) => (
                  <RowLink key={tpl.id} href={`/contracts/new?client=${client.id}&template=${tpl.id}${sp.engagement ? `&engagement=${sp.engagement}` : ""}`}>
                    <span className="flex items-center gap-3">
                      <FileSignature size={18} aria-hidden className="text-blue-tint" />
                      <span dir="auto" className="font-semibold">
                        {tpl.name}
                      </span>
                    </span>
                  </RowLink>
                ))}
              </div>
            )}
          </Card>
        </div>
      </>
    );
  }

  const engagements = await engagementOptions(client.id, true);
  // A client with one job: the contract is for it, so its price and subscription are filled in.
  const engagementId = engagements.find((o) => o.value === sp.engagement)?.value ?? (engagements.length === 1 ? engagements[0].value : null);
  const known = await knownValues(client.id, engagementId, me.id);
  const fields: FieldDef[] = [
    { name: "title", label: c.titleField, type: "text", defaultValue: `${template.name} — ${client.name}` },
    ...(engagements.length
      ? [{ name: "engagementId", label: c.engagement, type: "select", optional: true, options: engagements, defaultValue: engagementId ?? "" } as FieldDef]
      : []),
    ...templateFieldList(template.body).map(
      (f): FieldDef => ({
        name: `f_${f.key}`,
        label: f.key === "period" ? c.period : f.label,
        optional: f.optional || !!f.when,
        hint: f.when === "price_left" ? c.whenLeft : f.key === "period" && f.when ? c.whenSubscription : undefined,
        type: f.key === "period" ? "select" : isAmount(f.key) ? "money" : f.key.includes("terms") || f.key.includes("address") ? "textarea" : "text",
        options: f.key === "period" ? PERIODS.map((p) => ({ value: p, label: t.renewals.sub.every[p] })) : undefined,
        defaultValue: known[f.key] ?? "",
      }),
    ),
  ];

  return (
    <>
      {header}
      <div className="space-y-4 px-5">
        <Card>
          <SectionTitle>{c.fieldsTitle}</SectionTitle>
          <p dir="auto" className="font-semibold">
            {template.name}
          </p>
          <p className="mt-1 text-xs text-muted">{c.fieldsHint}</p>
        </Card>
        <SmartForm
          action={generateContract.bind(null, template.id, client.id)}
          fields={fields}
          submitLabel={c.generate}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
