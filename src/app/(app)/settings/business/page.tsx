import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { business } from "@/lib/documents";
import { getI18n } from "@/lib/i18n";
import { saveBusiness } from "./actions";
import { BusinessForm } from "./business-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.settings.business };
}

export default async function BusinessPage() {
  await requirePartner();
  const { t } = await getI18n();
  const s = t.settings;
  const biz = await business();
  return (
    <>
      <PageHeader title={s.business} subtitle={s.bizHint} back={{ href: "/settings", label: s.title }} />
      <div className="px-5 pb-6">
        <BusinessForm
          action={saveBusiness}
          defaults={biz}
          fields={[
            { name: "name", label: s.bizNameAr },
            { name: "name_en", label: s.bizNameEn, optional: true, ltr: true },
            { name: "address", label: s.bizAddress, optional: true },
            { name: "phone", label: s.bizPhone, optional: true, ltr: true, inputMode: "tel" },
            { name: "email", label: s.bizEmail, optional: true, ltr: true, inputMode: "email" },
            { name: "site", label: s.bizSite, optional: true, ltr: true, inputMode: "url" },
          ]}
          labels={{
            optional: t.app.optional,
            changed: t.app.changed,
            save: t.app.save,
            saving: t.app.saving,
            cancel: t.app.cancel,
            extra: s.bizExtra,
            extraHint: s.bizExtraHint,
            extraLabel: s.bizExtraLabel,
            extraValue: s.bizExtraValue,
            add: s.bizExtraAdd,
            remove: s.bizExtraRemove,
          }}
        />
      </div>
    </>
  );
}
