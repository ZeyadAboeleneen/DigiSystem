import { notFound } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { templateFieldList } from "@/lib/contracts";
import { db } from "@/lib/db";
import { saveTemplate } from "@/lib/doc-actions";
import { formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { templateFormFields } from "../fields";

export default async function EditTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { t } = await getI18n();
  const tpl = await db.contractTemplate.findUnique({ where: { id } }).catch(() => null);
  if (!tpl) notFound();
  const blanks = templateFieldList(tpl.body);

  return (
    <>
      <PageHeader title={t.templates.edit} subtitle={tpl.name} back={{ href: "/settings/templates", label: t.templates.title }} />
      <div className="space-y-4 px-5">
        <Card>
          <SectionTitle>{t.templates.blanks}</SectionTitle>
          <ul className="flex flex-wrap gap-2 text-xs">
            {blanks.map((b) => (
              <li key={b.key} dir="auto" className="rounded-full bg-surface-2 px-2.5 py-1">
                {b.key === "period" ? t.contracts.period : b.label}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{t.templates.changesHint}</p>
        </Card>
        <SmartForm edit
          action={saveTemplate.bind(null, id)}
          fields={templateFormFields(t, tpl)}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref="/settings/templates"
        />
      </div>
    </>
  );
}
