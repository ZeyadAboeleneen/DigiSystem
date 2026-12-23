import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Handshake, MessageCircle, Phone, RefreshCw } from "lucide-react";
import { SmartForm } from "@/components/smart-form";
import { Badge, Card, Notice, PageHeader, SecondaryLink } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { nextDueDate } from "@/lib/cycles";
import { db } from "@/lib/db";
import { formLabels, offerFields } from "@/lib/fields";
import { formatMoney, parseDay, todayCairo, toDay } from "@/lib/format";
import { getDict, getI18n } from "@/lib/i18n";
import { agreeOffer, loseOffer, reopenOffer, saveOffer } from "@/lib/offer-actions";
import { priceInsight } from "@/lib/price-hints";
import { whatsappNumber } from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).offers.one };
}

export default async function OfferPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { done } = await searchParams;
  const { t, lang } = await getI18n();
  const o = t.offers;
  const e = await db.engagement.findUnique({ where: { id }, include: { client: true } }).catch(() => null);
  if (!e) notFound();
  // Already agreed: it is a job now, with the job's own screen.
  if (e.status !== "lead" && e.status !== "offer_sent" && e.status !== "lost") redirect(`/engagements/${id}/edit`);
  const sub = e.subPrice && e.subCycle ? { price: e.subPrice, cycle: e.subCycle } : null;
  const hasPrice = Number(e.price.toString()) > 0;
  const priced = hasPrice || !!sub;
  const number = whatsappNumber(e.client.phone);
  const undo = (
    <form action={reopenOffer.bind(null, id)}>
      <button type="submit" className="h-9 rounded-full px-3 text-sm font-bold text-blue-tint">
        {done === "lost" ? t.app.undo : o.reopen}
      </button>
    </form>
  );

  return (
    <>
      <PageHeader title={e.title} back={{ href: "/offers", label: o.title }} />
      <div className="space-y-4 px-5">
        {done === "saved" && <Notice>{o.saved}</Notice>}
        <Card>
          <div className="flex items-start justify-between gap-3">
            <Link href={`/clients/${e.clientId}`} dir="auto" className="min-w-0 truncate font-bold text-blue-tint">
              {e.client.name}
            </Link>
            <Badge tone={e.status === "lost" ? "neutral" : "info"}>{t.enums.engagementStatus[e.status]}</Badge>
          </div>
          <p className="mt-1 text-xl font-bold">{hasPrice ? formatMoney(e.price, e.currency, lang) : <span className="text-sm text-muted">{o.noPrice}</span>}</p>
          {sub && (
            <p className="mt-1 flex items-center gap-1.5 text-sm">
              <RefreshCw size={14} aria-hidden className="text-blue-tint" />
              {formatMoney(sub.price, e.currency, lang)} {t.renewals.sub.every[sub.cycle]}
            </p>
          )}
          {e.client.phone && (
            <div className="mt-3 flex flex-wrap gap-2">
              {number && (
                <SecondaryLink href={`https://wa.me/${number}`} external>
                  <MessageCircle size={16} aria-hidden className="text-green-tint" />
                  {o.whatsapp}
                </SecondaryLink>
              )}
              <a href={`tel:${e.client.phone}`} dir="ltr" className="flex h-10 items-center gap-2 rounded-full bg-surface-2 px-3 text-[13px]">
                <Phone size={15} aria-hidden /> {e.client.phone}
              </a>
            </div>
          )}
          {e.status !== "lost" && (
            <div className="mt-4 border-t border-line pt-4">
              {priced ? (
                <form action={agreeOffer.bind(null, id)}>
                  {sub && (
                    <div className="mb-3">
                      <label htmlFor="subFirstDue" className="mb-1.5 block text-sm font-semibold">
                        {o.subFirstDue}
                      </label>
                      <input
                        id="subFirstDue"
                        name="subFirstDue"
                        type="date"
                        defaultValue={toDay(nextDueDate(parseDay(todayCairo()), sub.cycle))}
                        className="h-12 w-full rounded-2xl border border-line bg-surface-2 px-4 text-base text-paper focus:border-blue-tint focus:outline-none"
                      />
                    </div>
                  )}
                  <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-green font-bold text-navy transition active:scale-[0.98]">
                    <Handshake size={18} aria-hidden />
                    {o.agree}
                  </button>
                </form>
              ) : null}
              <p className="mt-2 text-center text-xs text-muted">{priced ? (sub ? o.agreeSubHint : o.agreeHint) : o.agreeNeedsPrice}</p>
              <form action={loseOffer.bind(null, id)} className="mt-2">
                <button type="submit" className="h-10 w-full rounded-full text-[13px] font-semibold text-muted">
                  {o.lose}
                </button>
              </form>
            </div>
          )}
        </Card>
        {e.status === "lost" ? (
          <Notice action={undo}>{o.lostNote}</Notice>
        ) : (
          <SmartForm edit
            action={saveOffer.bind(null, id)}
            fields={offerFields(t, { rec: e })}
            submitLabel={t.app.save}
            labels={formLabels(t)}
            cancelHref="/offers"
            insight={await priceInsight(t, lang)}
          />
        )}
      </div>
    </>
  );
}
