import type { Metadata } from "next";
import { SmartForm } from "@/components/smart-form";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { WHATSAPP_KINDS } from "@/lib/schemas";
import { defaultText, whatsappTexts } from "@/lib/whatsapp";
import { saveWhatsapp } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.whatsapp.title };
}

export default async function WhatsappPage() {
  await requirePartner();
  const { t } = await getI18n();
  const w = t.whatsapp;
  const texts = await whatsappTexts();
  return (
    <>
      <PageHeader title={w.title} subtitle={w.subtitle} back={{ href: "/settings", label: t.settings.title }} />
      <div className="space-y-4 px-5">
        <dl className="space-y-1.5 rounded-2xl border border-line px-4 py-3 text-xs text-muted">
          {Object.entries(w.blanks).map(([k, label]) => (
            <div key={k} className="flex gap-2">
              <dt dir="ltr" className="font-semibold text-paper">{`{${k}}`}</dt>
              <dd>{label}</dd>
            </div>
          ))}
        </dl>
        <SmartForm edit
          action={saveWhatsapp}
          fields={WHATSAPP_KINDS.flatMap((kind) =>
            (["ar", "en"] as const).map((l) => ({
              name: `${kind}_${l}`,
              label: w.fields[`${kind}_${l}`],
              type: "textarea" as const,
              optional: true,
              rows: 5,
              dir: l === "ar" ? ("rtl" as const) : ("ltr" as const),
              defaultValue: texts[`${kind}_${l}`] ?? defaultText(kind, l),
            })),
          )}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref="/settings"
        />
      </div>
    </>
  );
}
