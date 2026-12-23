import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, FileText, Pencil, Plus, RotateCcw } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Amount, MoneyRow } from "@/components/money";
import { WhatsappCard } from "@/components/whatsapp-card";
import { Badge, Card, Empty, Notice, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { db } from "@/lib/db";
import { setInvoiceVoid } from "@/lib/doc-actions";
import { walletLabel } from "@/lib/fields";
import { daysFromToday, fmt, formatDate, formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { invoicePaid } from "@/lib/invoices";
import { latestFx, pi } from "@/lib/money";
import { whatsappLinks } from "@/lib/whatsapp";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requirePartner();
  const inv = await db.invoice.findUnique({ where: { id: (await params).id }, select: { number: true } }).catch(() => null);
  return { title: inv?.number ?? "—" };
}

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  await requirePartner();
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const i = t.invoices;
  const [inv, fx] = await Promise.all([
    db.invoice
      .findUnique({
        where: { id },
        include: {
          client: { select: { id: true, name: true, phone: true } },
          engagement: { select: { title: true } },
          renewalCycle: { include: { renewal: { select: { name: true } } } },
          lines: { orderBy: { createdAt: "asc" } },
          payments: { where: { deletedAt: null }, include: { wallet: true }, orderBy: { receivedAt: "asc" } },
        },
      })
      .catch(() => null),
    latestFx(),
  ]);
  if (!inv) notFound();

  const total = pi(inv.total);
  const paid = invoicePaid(inv, inv.payments, fx?.rate ?? null);
  const left = Math.max(0, total - paid);
  const voided = inv.status === "void";
  const overdue = inv.status === "issued" && daysFromToday(inv.dueAt) < 0;
  const editable = !voided && inv.payments.length === 0;
  const back = encodeURIComponent(`/invoices/${id}`);

  const remind = inv.status === "issued" && left > 0;
  const wa = remind ? await whatsappLinks("invoice", inv.client.phone, { client: inv.client.name, item: inv.number, amount: left / 100, currency: inv.currency, date: inv.dueAt }) : null;

  return (
    <>
      <PageHeader title={inv.number} subtitle={inv.client.name} back={{ href: "/invoices", label: i.title }} />
      <div className="space-y-4 px-5">
        {sp.done === "voided" && (
          <Notice
            action={
              <form action={setInvoiceVoid.bind(null, id, false)}>
                <button type="submit" className="h-9 rounded-full px-3 text-sm font-bold text-blue-tint">
                  {t.app.undo}
                </button>
              </form>
            }
          >
            {i.voided}
          </Notice>
        )}
        {sp.error === "has_payments" && (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            {i.hasPayments}
          </p>
        )}

        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-2xl font-bold">
                <Amount p={total} currency={inv.currency} lang={lang} />
              </p>
              <p className="mt-1 text-xs text-muted">
                {formatDate(inv.issuedAt, lang)} · {fmt(i.dueOn, { date: formatDate(inv.dueAt, lang) })}
              </p>
            </div>
            <Badge tone={voided ? "neutral" : inv.status === "paid" ? "good" : overdue ? "bad" : "warn"}>
              {overdue ? i.overdue : i.status[inv.status]}
            </Badge>
          </div>
          {!voided && paid > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl bg-surface-2 p-3">
                <dt className="text-xs text-muted">{i.paid}</dt>
                <dd className="mt-1 font-bold text-green-tint">
                  <Amount p={Math.min(paid, total)} currency={inv.currency} lang={lang} />
                </dd>
              </div>
              <div className="rounded-xl bg-surface-2 p-3">
                <dt className="text-xs text-muted">{i.balanceDue}</dt>
                <dd className={`mt-1 font-bold ${left > 0 ? "text-warn" : ""}`}>
                  <Amount p={left} currency={inv.currency} lang={lang} />
                </dd>
              </div>
            </dl>
          )}
          <p className="mt-4 text-sm">
            <Link href={`/clients/${inv.client.id}?tab=docs`} className="font-semibold text-blue-tint">
              {inv.client.name}
            </Link>
            {inv.engagement && <span className="text-muted"> · {inv.engagement.title}</span>}
            {inv.renewalCycle && <span className="text-muted"> · {inv.renewalCycle.renewal.name}</span>}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <SecondaryLink href={`/api/pdf/invoice/${id}`} external>
              <FileText size={16} aria-hidden />
              {i.pdf}
            </SecondaryLink>
            {editable && (
              <SecondaryLink href={`/invoices/${id}/edit`}>
                <Pencil size={16} aria-hidden />
                {t.app.edit}
              </SecondaryLink>
            )}
          </div>
        </Card>

        {remind && <WhatsappCard links={wa} clientId={inv.client.id} t={t} />}

        <Card>
          <SectionTitle>{i.fields.lines}</SectionTitle>
          <ul className="divide-y divide-line">
            {inv.lines.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span dir="auto" className="block font-semibold">
                    {l.description}
                  </span>
                  <span className="text-xs text-muted">
                    {Number(l.qty.toString())} × {formatMoney(l.unitPrice, inv.currency, lang)}
                  </span>
                </span>
                <span className="font-bold">{formatMoney(l.total, inv.currency, lang)}</span>
              </li>
            ))}
          </ul>
          {inv.note && (
            <p dir="auto" className="mt-3 whitespace-pre-line text-sm text-muted">
              {inv.note}
            </p>
          )}
        </Card>

        <Card>
          <SectionTitle
            action={
              !voided && left > 0 ? (
                <Link href={`/money/payments/new?invoice=${id}&back=${back}`} className="flex items-center gap-1 text-xs font-semibold text-blue-tint">
                  <Plus size={14} aria-hidden />
                  {i.recordPayment}
                </Link>
              ) : undefined
            }
          >
            {i.payments}
          </SectionTitle>
          {inv.payments.length === 0 ? (
            <Empty title={i.noPayments} />
          ) : (
            <div className="divide-y divide-line">
              {inv.payments.map((p) => (
                <MoneyRow
                  key={p.id}
                  href={`/money/payments/${p.id}`}
                  title={formatDate(p.receivedAt, lang)}
                  sub={walletLabel(p.wallet)}
                  amount={
                    <span className="text-green-tint">
                      <Amount p={pi(p.amount)} currency={p.currency} lang={lang} />
                    </span>
                  }
                />
              ))}
            </div>
          )}
        </Card>

        {editable && (
          <form action={setInvoiceVoid.bind(null, id, true)}>
            <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-sm font-semibold text-danger">
              <Ban size={16} aria-hidden />
              {i.void}
            </button>
          </form>
        )}
        {voided && (
          <form action={setInvoiceVoid.bind(null, id, false)}>
            <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-sm font-semibold">
              <RotateCcw size={16} aria-hidden />
              {i.unvoid}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
