import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Handshake, Plus, Search } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { RecentClients } from "@/components/recent-clients";
import { Badge, Card, Empty, PageHeader, PrimaryLink, RowLink } from "@/components/ui";
import { db } from "@/lib/db";
import { fmt, formatMoney } from "@/lib/format";
import { clientOutstanding } from "@/lib/money";
import { getDict, getI18n } from "@/lib/i18n";
import { JOB_STATUS, OFFER_OPEN } from "@/lib/schemas";
import { searchTokens } from "@/lib/text";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).clients.title };
}

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePartner();
  const { t, lang } = await getI18n();
  const q = ((await searchParams).q ?? "").slice(0, 80);
  const tokens = searchTokens(q);

  const [clients, all, openOffers] = await Promise.all([
    db.client.findMany({
      where: tokens.length ? { AND: tokens.map((tok) => ({ searchText: { contains: tok } })) } : undefined,
      orderBy: [{ status: "asc" }, { name: "asc" }],
      include: { engagements: { select: { status: true } } },
      take: 200,
    }),
    q ? Promise.resolve([]) : db.client.findMany({ select: { id: true, name: true } }),
    db.engagement.count({ where: { status: { in: [...OFFER_OPEN] } } }),
  ]);
  const owed = await clientOutstanding(clients.map((c) => c.id));
  const jobs = (c: (typeof clients)[number]) => c.engagements.filter((e) => (JOB_STATUS as readonly string[]).includes(e.status)).length;
  const owedText = (id: string) => {
    const o = owed.get(id);
    if (!o) return null;
    return [o.EGP ? formatMoney(o.EGP / 100, "EGP", lang) : null, o.USD ? formatMoney(o.USD / 100, "USD", lang) : null].filter(Boolean).join(" + ");
  };

  return (
    <>
      <PageHeader
        title={t.clients.title}
        subtitle={t.clients.subtitle}
        action={
          <PrimaryLink href="/clients/new">
            <Plus size={18} aria-hidden />
            {t.clients.new}
          </PrimaryLink>
        }
      />
      <div className="space-y-4 px-5">
        <form role="search" className="relative">
          <label htmlFor="q" className="sr-only">
            {t.clients.search}
          </label>
          <Search size={18} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={t.clients.search}
            aria-describedby="q-hint"
            className="h-12 w-full rounded-2xl border border-line bg-surface-2 ps-11 pe-4 text-base text-paper placeholder:text-muted/60 focus:border-blue-tint focus:outline-none"
          />
          <p id="q-hint" className="mt-1.5 text-xs text-muted">
            {t.clients.searchHint}
          </p>
        </form>

        {!q && (
          <Link
            href="/offers"
            className="flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] border border-line/80 bg-surface/90 px-4 py-2.5 transition active:scale-[0.99]"
          >
            <Handshake size={18} aria-hidden className="shrink-0 text-green-tint" />
            <span className="flex-1 text-sm font-bold">{t.offers.title}</span>
            {openOffers > 0 && <Badge tone="info">{openOffers}</Badge>}
            <ChevronRight size={18} aria-hidden className="text-muted rtl:rotate-180" />
          </Link>
        )}

        {!q && <RecentClients clients={all} title={t.clients.recent} />}

        <Card>
          {clients.length === 0 ? (
            q ? (
              <Empty title={fmt(t.clients.noMatch, { q })} />
            ) : (
              <Empty title={t.clients.empty} hint={t.clients.emptyHint} />
            )
          ) : (
            <ul className="divide-y divide-line">
              {clients.map((c) => (
                <li key={c.id}>
                  <RowLink href={`/clients/${c.id}`}>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{c.name}</p>
                      <p className="truncate text-xs text-muted">
                        {[c.company, fmt(t.clients.engagementsCount, { n: jobs(c) })].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-2">
                      {owedText(c.id) && <span className="text-sm font-bold text-warn">{owedText(c.id)}</span>}
                      {c.status === "active" && jobs(c) === 0 && c.engagements.length > 0 && <Badge tone="info">{t.offers.possible}</Badge>}
                      {c.status !== "active" && (
                        <Badge tone={c.status === "archived" ? "neutral" : "warn"}>{t.enums.clientStatus[c.status]}</Badge>
                      )}
                    </span>
                  </RowLink>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
