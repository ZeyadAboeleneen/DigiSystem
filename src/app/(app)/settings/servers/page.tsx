import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Card, Empty, PageHeader, PrimaryLink, RowLink } from "@/components/ui";
import { db } from "@/lib/db";
import { fmt, formatMoney } from "@/lib/format";
import { getI18n } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.servers.title };
}

export default async function ServersPage() {
  await requirePartner();
  const { t, lang } = await getI18n();
  const servers = await db.server.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { assets: true } } } });

  return (
    <>
      <PageHeader
        title={t.servers.title}
        back={{ href: "/settings", label: t.settings.title }}
        action={
          <PrimaryLink href="/settings/servers/new">
            <Plus size={18} aria-hidden />
            {t.servers.new}
          </PrimaryLink>
        }
      />
      <div className="px-5">
        <Card>
          {servers.length === 0 ? (
            <Empty title={t.servers.empty} hint={t.servers.emptyHint} />
          ) : (
            <ul className="divide-y divide-line">
              {servers.map((s) => (
                <li key={s.id}>
                  <RowLink href={`/settings/servers/${s.id}`}>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.name}</p>
                      <p className="truncate text-xs text-muted">
                        {[s.provider, s.ip, fmt(t.servers.assetsCount, { n: s._count.assets })].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className="text-sm font-bold">{formatMoney(s.monthlyCost, s.costCurrency, lang)}</span>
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
