import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { saveTemplate } from "@/lib/doc-actions";
import { formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { templateFormFields } from "../fields";

export default async function NewTemplatePage() {
  await requirePartner();
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.templates.new} back={{ href: "/settings/templates", label: t.templates.title }} />
      <div className="px-5">
        <SmartForm
          action={saveTemplate.bind(null, null)}
          fields={templateFormFields(t)}
          submitLabel={t.templates.new}
          labels={formLabels(t)}
          cancelHref="/settings/templates"
        />
      </div>
    </>
  );
}
