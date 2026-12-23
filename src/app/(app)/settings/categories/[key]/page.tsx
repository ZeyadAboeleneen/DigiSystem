import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { categoryName, listCategories } from "@/lib/categories";
import { formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { saveCategory } from "../actions";
import { categoryFields } from "../fields";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.categories.edit };
}

export default async function EditCategoryPage({ params }: { params: Promise<{ key: string }> }) {
  await requirePartner();
  const key = decodeURIComponent((await params).key);
  const { t, lang } = await getI18n();
  const c = (await listCategories()).find((x) => x.key === key);
  if (!c) notFound();
  return (
    <>
      <PageHeader title={t.categories.edit} subtitle={categoryName(c, lang)} back={{ href: "/settings/categories", label: t.categories.title }} />
      <div className="px-5">
        <SmartForm edit
          action={saveCategory.bind(null, key)}
          fields={categoryFields(t, { en: categoryName(c, "en"), ar: categoryName(c, "ar") })}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref="/settings/categories"
        />
      </div>
    </>
  );
}
