import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Amount, MoneyRow } from "@/components/money";
import { Badge, Card, Empty, PageHeader, PrimaryLink } from "@/components/ui";
import { db } from "@/lib/db";
import { daysFromToday, fmt, formatDate } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { invoicePaid } from "@/lib/invoices";
import { latestFx, pi } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.invoices.title };
}

const FILTERS = ["open", "paid", "all"] as const;
type Filter = (typeof FILTERS)[number];

// Who hasn't paid (spec §4.12): unpaid first, oldest due date first.
export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await requirePartner();
  const sp = await searchParams;
  const filter: Filter = (FILTERS as readonly string[]).includes(sp.f ?? "") ? (sp.f as Filter) : "open";
  const { t, lang } = await getI18n();
  const i = t.invoices;
  const where = filter === "open" ? { status: "issued" as const } : filter === "paid" ? { status: "paid" as const } : {};
  const [list, fx] = await Promise.all([
    db.invoice.findMany({
      where,
      include: {
        client: { select: { name: true } },
        payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } },
      },
      orderBy: filter === "open" ? { dueAt: "asc" } : { issuedAt: "desc" },
      take: 300,
    }),
    latestFx(),
  ]);

  return (
    <>
      <PageHeader
        title={i.title}
        subtitle={i.subtitle}
        back={{ href: "/money", label: t.money.title }}
        action={
          <PrimaryLink href="/invoices/new">
            <Plus size={16} aria-hidden />
            {i.new}
          </PrimaryLink>
        }
      />
      <div className="space-y-4 px-5">
        <nav aria-label={i.title} className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">
          {FILTERS.map((f) => (
            <Link
              key={f}
              href={`/invoices?f=${f}`}
              aria-current={filter === f ? "page" : undefined}
              className={`flex h-10 items-center justify-center rounded-xl text-xs font-semibold ${filter === f ? "bg-blue text-paper" : "text-muted"}`}
            >
              {i.filter[f]}
            </Link>
          ))}
        </nav>
        <Card>
          {list.length === 0 ? (
            <Empty title={i.empty} hint={i.emptyHint} />
          ) : (
            <div className="divide-y divide-line">
              {list.map((inv) => {
                const left = Math.max(0, pi(inv.total) - invoicePaid(inv, inv.payments, fx?.rate ?? null));
                const overdue = inv.status === "issued" && daysFromToday(inv.dueAt) < 0;
                return (
                  <MoneyRow
                    key={inv.id}
                    href={`/invoices/${inv.id}`}
                    title={
                      <>
                        <span dir="ltr">{inv.number}</span> · <span dir="auto">{inv.client.name}</span>
                      </>
                    }
                    sub={
                      <>
                        {fmt(i.dueOn, { date: formatDate(inv.dueAt, lang) })}{" "}
                        {inv.status !== "issued" ? <Badge tone={inv.status === "paid" ? "good" : "neutral"}>{i.status[inv.status]}</Badge> : overdue ? <Badge tone="bad">{i.overdue}</Badge> : null}
                      </>
                    }
                    amount={
                      <span className={inv.status === "issued" ? (overdue ? "text-danger" : "text-warn") : ""}>
                        <Amount p={inv.status === "issued" ? left : pi(inv.total)} currency={inv.currency} lang={lang} />
                      </span>
                    }
                  />
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
