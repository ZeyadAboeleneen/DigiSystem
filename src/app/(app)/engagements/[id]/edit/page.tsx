import { notFound, redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth";
import { SmartForm } from "@/components/smart-form";
import { SubscriptionList } from "@/components/subscription-list";
import { Card, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { Plus } from "lucide-react";
import { saveEngagement } from "@/lib/actions";
import { db } from "@/lib/db";
import { engagementFields, formLabels } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { subscriptionsOf } from "@/lib/renewals";

export default async function EditEngagementPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { t, lang } = await getI18n();
  const e = await db.engagement.findUnique({ where: { id }, include: { client: true, renewals: subscriptionsOf } }).catch(() => null);
  if (!e) notFound();
  if (e.status === "lead" || e.status === "offer_sent" || e.status === "lost") redirect(`/offers/${id}`);
  const back = `/clients/${e.clientId}?tab=work`;

  return (
    <>
      <PageHeader title={t.engagements.edit} back={{ href: back, label: e.client.name }} />
      <div className="space-y-5 px-5">
        <Card>
          <SectionTitle>{t.renewals.sub.title}</SectionTitle>
          {e.renewals.length > 0 && (
            <>
              <SubscriptionList list={e.renewals} t={t} lang={lang} />
              <p className="mt-2 text-xs text-muted">{t.renewals.sub.jobHint}</p>
            </>
          )}
          <div className="mt-3">
            <SecondaryLink href={`/renewals/new?job=${id}`}>
              <Plus size={16} aria-hidden />
              {t.renewals.sub.add}
            </SecondaryLink>
          </div>
        </Card>
        <SmartForm edit
          action={saveEngagement.bind(null, e.clientId, id)}
          fields={engagementFields(t, e)}
          submitLabel={t.app.save}
          labels={formLabels(t)}
          cancelHref={back}
        />
      </div>
    </>
  );
}
