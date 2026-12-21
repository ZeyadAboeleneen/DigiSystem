import { Card, Empty, PrimaryLink } from "@/components/ui";
import type { Dict } from "@/i18n/en";

/** Shown instead of a money form until at least one wallet exists. */
export function NoWallets({ t }: { t: Dict }) {
  return (
    <div className="px-5">
      <Card>
        <Empty title={t.money.wallets.empty} hint={t.money.wallets.emptyHint} />
        <div className="mt-4 flex justify-center">
          <PrimaryLink href="/money/wallets/new">{t.money.wallets.new}</PrimaryLink>
        </div>
      </Card>
    </div>
  );
}
