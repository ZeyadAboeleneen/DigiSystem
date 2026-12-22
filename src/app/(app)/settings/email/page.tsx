import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { EmailForm } from "./email-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.settings.emailTitle };
}

export default async function EmailPage() {
  const me = await requirePartner();
  const { t } = await getI18n();
  const s = t.settings;
  return (
    <>
      <PageHeader title={s.emailTitle} subtitle={s.emailIntro} back={{ href: "/settings", label: s.title }} />
      <div className="px-5 pb-6">
        <EmailForm current={me.email} t={t.auth} s={s} />
      </div>
    </>
  );
}
