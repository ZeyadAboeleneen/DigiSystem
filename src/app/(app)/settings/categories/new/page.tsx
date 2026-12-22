import type { Metadata } from "next";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { saveCategory } from "../actions";
import { categoryFields } from "../fields";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.categories.new };
}

export default async function NewCategoryPage() {
  await requirePartner();
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.categories.new} back={{ href: "/settings/categories", label: t.categories.title }} />
      <div className="px-5">
        <SmartForm action={saveCategory.bind(null, null)} fields={categoryFields(t)} submitLabel={t.app.save} labels={formLabels(t)} cancelHref="/settings/categories" />
      </div>
    </>
  );
}
