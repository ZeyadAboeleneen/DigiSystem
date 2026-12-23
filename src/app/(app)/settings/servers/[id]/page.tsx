import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Badge, Card, Empty, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { CYCLE_MONTHS } from "@/lib/cycles";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requirePartner();
  const s = await db.server.findUnique({ where: { id: (await params).id }, select: { name: true } }).catch(() => null);
  return { title: s?.name ?? "—" };
}

export default async function ServerPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePartner();
  const { id } = await params;
  const { t, lang } = await getI18n();
  const server = await db.server
    .findUnique({
      where: { id },
      include: {
        assets: { orderBy: { name: "asc" }, include: { client: { select: { id: true, name: true } } } },
        renewals: { where: { active: true, renewedBy: "digitiva" } },
      },
    })
    .catch(() => null);
  if (!server) notFound();

  // What hosted clients are charged per month, per currency (no FX mixing until Phase 2).
  const charged = new Map<string, number>();
  for (const r of server.renewals) {
    const monthly = Number(r.clientPrice.toString()) / CYCLE_MONTHS[r.cycle];
    charged.set(r.clientCurrency, (charged.get(r.clientCurrency) ?? 0) + monthly);
  }
  const cost = Number(server.monthlyCost.toString());
  const sameCurrency = charged.size === 1 && charged.has(server.costCurrency);
  const losing = sameCurrency && (charged.get(server.costCurrency) ?? 0) < cost;

  return (
    <>
      <PageHeader
        title={server.name}
        subtitle={[server.provider, server.region].filter(Boolean).join(" · ") || undefined}
        back={{ href: "/settings/servers", label: t.servers.title }}
      />
      <div className="space-y-4 px-5">
        <Card>
          <dl className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-xs text-muted">{t.servers.monthlyCost}</dt>
              <dd className="mt-1 text-lg font-bold">{formatMoney(server.monthlyCost, server.costCurrency, lang)}</dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-xs text-muted">{t.servers.monthlyCharged}</dt>
              <dd className={`mt-1 text-lg font-bold ${losing ? "text-danger" : ""}`}>
                {charged.size === 0
                  ? t.app.none
                  : [...charged].map(([cur, amt]) => formatMoney(Math.round(amt * 100) / 100, cur, lang)).join(" + ")}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted">{t.servers.chargesHint}</p>
          {server.ip && (
            <p className="mt-3 text-sm">
              <span className="text-muted">{t.servers.fields.ip}: </span>
              <span dir="ltr">{server.ip}</span>
            </p>
          )}
          {server.notes && <p className="mt-3 whitespace-pre-line text-sm text-muted">{server.notes}</p>}
          <div className="mt-4">
            <SecondaryLink href={`/settings/servers/${id}/edit`}>
              <Pencil size={16} aria-hidden />
              {t.app.edit}
            </SecondaryLink>
          </div>
        </Card>

        <Card>
          <SectionTitle>{t.servers.hosted}</SectionTitle>
          {server.assets.length === 0 ? (
            <Empty title={t.servers.hostedEmpty} />
          ) : (
            <ul className="divide-y divide-line">
              {server.assets.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link href={`/assets/${a.id}/edit`} className="block truncate font-semibold">
                      {a.name}
                    </Link>
                    <Link href={`/clients/${a.client.id}?tab=assets`} className="block truncate text-xs text-muted">
                      {a.client.name}
                    </Link>
                  </div>
                  <Badge tone={a.status === "active" ? "good" : a.status === "expired" ? "bad" : "warn"}>
                    {t.enums.assetKind[a.kind]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
