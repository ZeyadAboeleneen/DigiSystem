import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Banknote, Check, Pencil, Pause, Play, Receipt } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { RenewalCard } from "@/components/renewal-card";
import { RenewedNotice } from "@/components/renewed-notice";
import { WhatsappCard } from "@/components/whatsapp-card";
import { Badge, Card, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { setRenewalActive } from "@/lib/actions";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { pi } from "@/lib/money";
import { alertDays } from "@/lib/renewals";
import { whatsappLinks } from "@/lib/whatsapp";

const OPEN = ["upcoming", "due", "paid_cost", "collected"];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requirePartner();
  const r = await db.renewal.findUnique({ where: { id: (await params).id }, select: { name: true } }).catch(() => null);
  return { title: r?.name ?? "—" };
}

export default async function RenewalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ renewed?: string; next?: string }>;
}) {
  await requirePartner();
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const r = await db.renewal
    .findUnique({
      where: { id },
      include: {
        client: { select: { id: true, name: true, phone: true } },
        asset: { select: { name: true } },
        engagement: { select: { title: true } },
        server: { select: { id: true, name: true } },
        cycles: {
          orderBy: { dueAt: "desc" },
          include: {
            payments: { where: { deletedAt: null }, select: { id: true } },
            expenses: { where: { deletedAt: null }, select: { id: true } },
          },
        },
      },
    })
    .catch(() => null);
  if (!r) notFound();
  const days = await alertDays();
  const open = [...r.cycles].reverse().find((c) => OPEN.includes(c.status));
  const here = `/renewals/${id}`;

  // A reminder only makes sense while the client still has this renewal to pay.
  const remind = r.client && r.active && open && !open.payments.length && r.renewedBy === "digitiva" && pi(r.clientPrice) > 0;
  const wa = remind ? await whatsappLinks("renewal", r.client!.phone, { client: r.client!.name, item: r.name, amount: r.clientPrice, currency: r.clientCurrency, date: open.dueAt }) : null;

  const details: [string, string | null | undefined][] = [
    [t.renewals.fields.vendor, r.vendor],
    [t.renewals.fields.engagement, r.engagement?.title],
    [t.renewals.fields.asset, r.asset?.name],
    [t.renewals.fields.server, r.server?.name],
    [t.renewals.fields.cycle, t.enums.cycle[r.cycle]],
    [t.renewals.fields.occurredOn, formatDate(r.occurredOn, lang)],
  ];

  return (
    <>
      <PageHeader title={r.name} back={{ href: "/renewals", label: t.renewals.title }} />
      <div className="space-y-4 px-5">
        <RenewedNotice renewalId={sp.renewed} next={sp.next} back={here} t={t} lang={lang} />
        <RenewalCard r={{ ...r, dueAt: open?.dueAt ?? null }} t={t} lang={lang} alertDays={days} back={here} />

        {open && r.renewedBy === "digitiva" && (
          <div className="grid grid-cols-2 gap-2">
            <Link
              href={`/money/expenses/new?cycle=${open.id}&back=${encodeURIComponent(here)}`}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-semibold ${open.expenses.length ? "border-green/40 text-green-tint" : "border-line"}`}
            >
              {open.expenses.length ? <Check size={16} aria-hidden /> : <Receipt size={16} aria-hidden />}
              {open.expenses.length ? t.money.cycle.costPaid : t.money.cycle.recordCost}
            </Link>
            <Link
              href={`/money/payments/new?cycle=${open.id}&back=${encodeURIComponent(here)}`}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-semibold ${open.payments.length ? "border-green/40 text-green-tint" : "border-line"}`}
            >
              {open.payments.length ? <Check size={16} aria-hidden /> : <Banknote size={16} aria-hidden />}
              {open.payments.length ? t.money.cycle.collected : t.money.cycle.recordPayment}
            </Link>
          </div>
        )}

        {remind && <WhatsappCard links={wa} clientId={r.client!.id} t={t} />}

        <Card>
          <dl className="space-y-2 text-sm">
            {details
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-end">{value}</dd>
                </div>
              ))}
          </dl>
          {r.notes && <p className="mt-3 whitespace-pre-line text-sm text-muted">{r.notes}</p>}
          <div className="mt-4 flex gap-2">
            <SecondaryLink href={`/renewals/${id}/edit`}>
              <Pencil size={16} aria-hidden />
              {t.app.edit}
            </SecondaryLink>
            <form action={setRenewalActive.bind(null, id, !r.active)}>
              <button type="submit" className="flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-muted">
                {r.active ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
                {r.active ? t.renewals.stop : t.renewals.resume}
              </button>
            </form>
          </div>
        </Card>

        <Card>
          <SectionTitle>{t.renewals.history}</SectionTitle>
          <ul className="divide-y divide-line">
            {r.cycles.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                <span>
                  {formatDate(c.dueAt, lang)}
                  {c.expenses.length > 0 && <span className="ms-2 text-xs text-muted">· {t.money.cycle.costPaid}</span>}
                  {c.payments.length > 0 && <span className="ms-2 text-xs text-green-tint">· {t.money.cycle.collected}</span>}
                </span>
                <Badge tone={c.status === "settled" ? "good" : c.status === "skipped" ? "neutral" : "info"}>
                  {c.status === "settled" ? t.renewals.markRenewed : t.renewals.nextDue}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
