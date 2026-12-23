import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Amount, MoneyRow } from "@/components/money";
import { Badge, Card, Empty, PageHeader, PrimaryLink } from "@/components/ui";
import { walletLabel } from "@/lib/fields";
import { getI18n } from "@/lib/i18n";
import { walletsWithBalances } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.money.wallets.title };
}

export default async function WalletsPage() {
  await requirePartner();
  const { t, lang } = await getI18n();
  const w = t.money.wallets;
  const wallets = await walletsWithBalances(true);
  return (
    <>
      <PageHeader
        title={w.title}
        back={{ href: "/money", label: t.money.title }}
        action={
          <PrimaryLink href="/money/wallets/new">
            <Plus size={18} aria-hidden />
            {w.new}
          </PrimaryLink>
        }
      />
      <div className="px-5">
        <Card>
          {wallets.length === 0 ? (
            <Empty title={w.empty} hint={w.emptyHint} />
          ) : (
            <div className="divide-y divide-line">
              {wallets.map((x) => (
                <MoneyRow
                  key={x.id}
                  href={`/money/wallets/${x.id}`}
                  title={
                    <>
                      {walletLabel(x)} {!x.active && <Badge>{w.inactive}</Badge>}
                    </>
                  }
                  sub={`${t.enums.walletKind[x.kind]} · ${x.holder?.name ?? w.company}`}
                  amount={<Amount p={x.balance} currency={x.currency} lang={lang} tone />}
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
