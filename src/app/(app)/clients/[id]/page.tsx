import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Archive, ExternalLink, FileSignature, Mail, Pencil, Phone, Plus, RotateCcw } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { ClientLinkCard } from "@/components/client-link-card";
import { RememberClient } from "@/components/recent-clients";
import { RenewalCard } from "@/components/renewal-card";
import { RenewedNotice } from "@/components/renewed-notice";
import { Badge, Card, Empty, Notice, SecondaryLink, SectionTitle } from "@/components/ui";
import { setClientArchived } from "@/lib/actions";
import { db } from "@/lib/db";
import { fmt, formatDate, formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { SubscriptionList } from "@/components/subscription-list";
import { alertDays, subscriptionsOf } from "@/lib/renewals";
import type { Dict } from "@/i18n/en";
import type { Lang } from "@/lib/format";
import { Amount, MoneyRow } from "@/components/money";
import { walletLabel } from "@/lib/fields";
import { latestFx, paidToward, pi } from "@/lib/money";
import { invoicePaid } from "@/lib/invoices";
import { daysFromToday } from "@/lib/format";
import { JOB_STATUS } from "@/lib/schemas";

const TABS = ["work", "assets", "renewals", "money", "docs"] as const;
type Tab = (typeof TABS)[number];

async function load(id: string) {
  return db.client
    .findUnique({
      where: { id },
      include: {
        engagements: { orderBy: { occurredOn: "desc" }, include: { renewals: subscriptionsOf } },
        assets: { orderBy: { occurredOn: "desc" }, include: { server: true } },
        renewals: {
          orderBy: { createdAt: "desc" },
          include: { cycles: { where: { status: { in: ["upcoming", "due", "paid_cost", "collected"] } }, orderBy: { dueAt: "asc" }, take: 1 } },
        },
      },
    })
    .catch(() => null);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requirePartner();
  const client = await db.client.findUnique({ where: { id: (await params).id }, select: { name: true } }).catch(() => null);
  return { title: client?.name ?? "—" };
}

export default async function ClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; done?: string; renewed?: string; next?: string }>;
}) {
  await requirePartner();
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "work";
  const { t, lang } = await getI18n();
  const client = await load(id);
  if (!client) notFound();
  const days = await alertDays();
  const here = `/clients/${id}?tab=${tab}`;
  const archived = client.status === "archived";

  const counts: Record<Tab, number | null> = {
    work: client.engagements.length,
    assets: client.assets.length,
    renewals: client.renewals.length,
    money: null,
    docs: null,
  };

  return (
    <div className="space-y-3.5 px-5 pt-4">
      <RememberClient id={client.id} />
      <Link href="/clients" className="inline-flex h-9 items-center gap-1 text-[13px] font-semibold text-blue-tint">
        <ChevronLeft size={18} aria-hidden className="rtl:hidden" />
        <ChevronRight size={18} aria-hidden className="ltr:hidden" />
        {t.clients.title}
      </Link>

      {sp.done === "archived" && (
        <Notice
          action={
            <form action={setClientArchived.bind(null, id, false)}>
              <button type="submit" className="h-9 rounded-full px-3 text-sm font-bold text-blue-tint">
                {t.app.undo}
              </button>
            </form>
          }
        >
          {t.clients.archived}
        </Notice>
      )}
      {sp.done === "restored" && <Notice>{t.clients.restored}</Notice>}
      {sp.done === "link-off" && <Notice>{t.clientLink.isOff}</Notice>}
      {sp.done === "agreed" && <Notice>{t.offers.agreed}</Notice>}
      {sp.done === "sold" && <Notice>{t.money.quick.done}</Notice>}
      <RenewedNotice renewalId={sp.renewed} next={sp.next} back={here} t={t} lang={lang} />

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 dir="auto" className="text-xl font-bold tracking-tight rtl:text-right">{client.name}</h1>
            <span aria-hidden className="mt-1.5 mb-1 block h-[3px] w-7 rounded-full bg-linear-to-r from-blue-tint to-green-tint" />
            {client.company && <p className="text-sm text-muted">{client.company}</p>}
            {client.firstWorkAt && (
              <p className="mt-1 text-xs text-muted">{fmt(t.clients.since, { date: formatDate(client.firstWorkAt, lang) })}</p>
            )}
          </div>
          {client.status !== "active" && (
            <Badge tone={archived ? "neutral" : "warn"}>{t.enums.clientStatus[client.status]}</Badge>
          )}
        </div>

        {(client.phone || client.email) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {client.phone && (
              <a href={`tel:${client.phone}`} dir="ltr" className="flex h-9 items-center gap-2 rounded-full bg-surface-2 px-3 text-[13px]">
                <Phone size={15} aria-hidden /> {client.phone}
              </a>
            )}
            {client.email && (
              <a href={`mailto:${client.email}`} dir="ltr" className="flex h-9 items-center gap-2 rounded-full bg-surface-2 px-3 text-[13px]">
                <Mail size={15} aria-hidden /> {client.email}
              </a>
            )}
          </div>
        )}
        {client.notes && <p className="mt-4 whitespace-pre-line text-sm text-muted">{client.notes}</p>}

        <div className="mt-4 flex gap-2">
          <SecondaryLink href={`/clients/${id}/edit`}>
            <Pencil size={16} aria-hidden />
            {t.app.edit}
          </SecondaryLink>
          <form action={setClientArchived.bind(null, id, !archived)}>
            <button type="submit" className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted">
              {archived ? <RotateCcw size={16} aria-hidden /> : <Archive size={16} aria-hidden />}
              {archived ? t.clients.unarchive : t.clients.archive}
            </button>
          </form>
        </div>
      </Card>

      <nav aria-label={t.clients.title} className="flex gap-0.5 rounded-2xl bg-surface p-1">
        {TABS.map((key) => (
          <Link
            key={key}
            href={`/clients/${id}?tab=${key}`}
            aria-current={tab === key ? "page" : undefined}
            className={`flex h-10 flex-auto items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1 text-[11px] font-semibold min-[360px]:text-xs transition-colors ${
              tab === key ? "bg-blue text-paper" : "text-muted"
            }`}
          >
            {t.clients.tabs[key]}
            {counts[key] ? <span className="text-[10px] opacity-70">{counts[key]}</span> : null}
          </Link>
        ))}
      </nav>

      {tab === "work" && (
        <section className="space-y-3">
          <div className="flex justify-end gap-2">
            <SecondaryLink href={`/offers/new?client=${id}`}>
              <Plus size={16} aria-hidden />
              {t.offers.new}
            </SecondaryLink>
            <SecondaryLink href={`/clients/${id}/engagements/new`}>
              <Plus size={16} aria-hidden />
              {t.engagements.new}
            </SecondaryLink>
          </div>
          {client.engagements.length === 0 ? (
            <Empty title={t.engagements.empty} hint={t.engagements.emptyHint} />
          ) : (
            client.engagements.map((e) => (
              <div key={e.id} className="rounded-2xl border border-line bg-surface">
              <Link
                href={(JOB_STATUS as readonly string[]).includes(e.status) ? `/engagements/${e.id}/edit` : `/offers/${e.id}`}
                className="block rounded-2xl p-4 transition-colors active:bg-surface-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p dir="auto" className="truncate text-[15px] font-bold rtl:text-right">{e.title}</p>
                    <p className="text-xs text-muted">
                      {t.enums.engagementType[e.type]}
                      {e.size ? ` · ${t.enums.engagementSize[e.size]}` : ""} · {formatDate(e.occurredOn, lang)}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="whitespace-nowrap text-[15px] font-bold">{Number(e.price.toString()) > 0 || (JOB_STATUS as readonly string[]).includes(e.status) ? formatMoney(e.price, e.currency, lang) : t.offers.noPrice}</p>
                    <Badge tone={e.status === "delivered" ? "good" : e.status === "cancelled" || e.status === "lost" ? "neutral" : "info"}>
                      {t.enums.engagementStatus[e.status]}
                    </Badge>
                  </div>
                </div>
                {e.scopeNotes && <p className="mt-2 line-clamp-2 text-xs text-muted">{e.scopeNotes}</p>}
              </Link>
              {e.renewals.length > 0 && (
                <div className="border-t border-line px-4">
                  <SubscriptionList list={e.renewals} t={t} lang={lang} />
                </div>
              )}
              </div>
            ))
          )}
        </section>
      )}

      {tab === "assets" && (
        <section className="space-y-3">
          <div className="flex justify-end">
            <SecondaryLink href={`/clients/${id}/assets/new`}>
              <Plus size={16} aria-hidden />
              {t.assets.new}
            </SecondaryLink>
          </div>
          {client.assets.length === 0 ? (
            <Empty title={t.assets.empty} hint={t.assets.emptyHint} />
          ) : (
            client.assets.map((a) => (
              <div key={a.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/assets/${a.id}/edit`} className="min-w-0">
                    <p className="truncate font-bold">{a.name}</p>
                    <p className="text-xs text-muted">
                      {t.enums.assetKind[a.kind]}
                      {a.server ? ` · ${a.server.name}` : ""}
                      {a.provider ? ` · ${a.provider}` : ""}
                    </p>
                  </Link>
                  <Badge tone={a.status === "active" ? "good" : a.status === "expired" ? "bad" : "warn"}>
                    {t.enums.assetStatus[a.status]}
                  </Badge>
                </div>
                {a.url && (
                  <a href={a.url} target="_blank" rel="noreferrer" dir="ltr" className="mt-2 inline-flex items-center gap-1 text-xs text-blue-tint">
                    {a.url.replace(/^https?:\/\//, "")} <ExternalLink size={12} aria-hidden />
                  </a>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {tab === "renewals" && (
        <section className="space-y-3">
          <div className="flex justify-end">
            <SecondaryLink href={`/renewals/new?client=${id}`}>
              <Plus size={16} aria-hidden />
              {t.renewals.new}
            </SecondaryLink>
          </div>
          {client.renewals.length === 0 ? (
            <Empty title={t.renewals.empty} hint={t.renewals.emptyHint} />
          ) : (
            client.renewals.map((r) => (
              <RenewalCard
                key={r.id}
                r={{ ...r, client: null, dueAt: r.cycles[0]?.dueAt ?? null }}
                t={t}
                lang={lang}
                alertDays={days}
                back={here}
                showClient={false}
              />
            ))
          )}
        </section>
      )}

      {tab === "money" && <MoneyTab clientId={id} t={t} lang={lang} />}
      {tab === "docs" && (
        <>
          <ClientLinkCard client={client} t={t} lang={lang} />
          <DocsTab clientId={id} t={t} lang={lang} />
        </>
      )}
    </div>
  );
}

/** What each job cost, what's paid and what's left, then every payment (spec §4.2). */
async function MoneyTab({ clientId, t, lang }: { clientId: string; t: Dict; lang: Lang }) {
  const ct = t.money.clientTab;
  const [engagements, payments, fx] = await Promise.all([
    db.engagement.findMany({
      where: { clientId, status: { in: [...JOB_STATUS] } },
      include: { payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } } },
      orderBy: { occurredOn: "desc" },
    }),
    db.payment.findMany({ where: { clientId, deletedAt: null }, include: { wallet: true, engagement: { select: { title: true } } }, orderBy: { receivedAt: "desc" } }),
    latestFx(),
  ]);
  const back = encodeURIComponent(`/clients/${clientId}?tab=money`);
  // A job sold as a subscription only has no price of its own to follow here.
  const priced = engagements.filter((e) => pi(e.price) > 0 || e.payments.length > 0);

  return (
    <section className="space-y-3">
      <div className="flex justify-end">
        <SecondaryLink href={`/money/payments/new?client=${clientId}&back=${back}`}>
          <Plus size={16} aria-hidden />
          {ct.addPayment}
        </SecondaryLink>
      </div>
      {priced.length > 0 && (
        <Card>
          <div className="divide-y divide-line">
            {priced.map((e) => {
              const paid = paidToward(e, e.payments, fx?.rate ?? null);
              const left = pi(e.price) - paid;
              const cancelled = e.status === "cancelled";
              return (
                <MoneyRow
                  key={e.id}
                  href={left > 0 && !cancelled ? `/money/payments/new?client=${clientId}&engagement=${e.id}&back=${back}` : undefined}
                  title={e.title}
                  sub={fmt(ct.paidOf, { paid: formatMoney(paid / 100, e.currency, lang), price: formatMoney(e.price, e.currency, lang) })}
                  amount={
                    cancelled ? (
                      <Badge>{t.enums.engagementStatus.cancelled}</Badge>
                    ) : left > 0 ? (
                      <span className="text-warn"><Amount p={left} currency={e.currency} lang={lang} /></span>
                    ) : (
                      <Badge tone="good">{ct.settled}</Badge>
                    )
                  }
                />
              );
            })}
          </div>
        </Card>
      )}
      <Card>
        <SectionTitle>{ct.payments}</SectionTitle>
        {payments.length === 0 ? (
          <Empty title={ct.noPayments} />
        ) : (
          <div className="divide-y divide-line">
            {payments.map((p) => (
              <MoneyRow
                key={p.id}
                href={`/money/payments/${p.id}`}
                title={p.engagement?.title ?? walletLabel(p.wallet)}
                sub={`${formatDate(p.receivedAt, lang)} · ${walletLabel(p.wallet)}`}
                amount={<span className="text-green-tint"><Amount p={pi(p.amount)} currency={p.currency} lang={lang} /></span>}
              />
            ))}
          </div>
        )}
      </Card>
    </section>
  );
}

/** Invoices and contracts for this client (spec §4.1, §4.12). */
async function DocsTab({ clientId, t, lang }: { clientId: string; t: Dict; lang: Lang }) {
  const [invoices, contracts, fx] = await Promise.all([
    db.invoice.findMany({
      where: { clientId },
      include: { payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } } },
      orderBy: { issuedAt: "desc" },
    }),
    db.contract.findMany({ where: { clientId }, orderBy: { createdAt: "desc" } }),
    latestFx(),
  ]);
  const back = encodeURIComponent(`/clients/${clientId}?tab=docs`);
  const i = t.invoices;
  const c = t.contracts;

  return (
    <section className="space-y-3">
      <Card>
        <SectionTitle
          action={
            <Link href={`/invoices/new?client=${clientId}&back=${back}`} className="flex items-center gap-1 text-xs font-semibold text-blue-tint">
              <Plus size={14} aria-hidden />
              {i.new}
            </Link>
          }
        >
          {i.title}
        </SectionTitle>
        {invoices.length === 0 ? (
          <Empty title={i.empty} hint={i.emptyHint} />
        ) : (
          <div className="divide-y divide-line">
            {invoices.map((inv) => {
              const left = Math.max(0, pi(inv.total) - invoicePaid(inv, inv.payments, fx?.rate ?? null));
              const overdue = inv.status === "issued" && daysFromToday(inv.dueAt) < 0;
              return (
                <MoneyRow
                  key={inv.id}
                  href={`/invoices/${inv.id}`}
                  title={<span dir="ltr">{inv.number}</span>}
                  sub={fmt(i.dueOn, { date: formatDate(inv.dueAt, lang) })}
                  amount={
                    inv.status === "issued" ? (
                      <span className={overdue ? "text-danger" : "text-warn"}>
                        <Amount p={left} currency={inv.currency} lang={lang} />
                      </span>
                    ) : (
                      <Badge tone={inv.status === "paid" ? "good" : "neutral"}>{i.status[inv.status]}</Badge>
                    )
                  }
                />
              );
            })}
          </div>
        )}
      </Card>
      <Card>
        <SectionTitle
          action={
            <Link href={`/contracts/new?client=${clientId}`} className="flex items-center gap-1 text-xs font-semibold text-blue-tint">
              <Plus size={14} aria-hidden />
              {c.new}
            </Link>
          }
        >
          {c.title}
        </SectionTitle>
        {contracts.length === 0 ? (
          <Empty title={c.empty} hint={c.emptyHint} />
        ) : (
          <div className="divide-y divide-line">
            {contracts.map((k) => (
              <MoneyRow
                key={k.id}
                href={`/contracts/${k.id}`}
                title={
                  <span className="inline-flex items-center gap-2">
                    <FileSignature size={15} aria-hidden className="text-blue-tint" />
                    <span dir="auto">{k.title}</span>
                  </span>
                }
                sub={formatDate(k.occurredOn, lang)}
                amount={<Badge tone={k.status === "signed" ? "good" : k.status === "sent" ? "info" : "neutral"}>{c.status[k.status]}</Badge>}
              />
            ))}
          </div>
        )}
      </Card>
    </section>
  );
}
