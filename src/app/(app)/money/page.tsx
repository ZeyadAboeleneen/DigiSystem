import type { Metadata } from "next";
import { Card, Empty, PageHeader } from "@/components/ui";
import { getDict } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).money.title };
}

export default async function Page() {
  const t = (await getDict()).money;
  return (
    <>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="px-5">
        <Card>
          <Empty title={t.empty} hint={t.emptyHint} />
        </Card>
      </div>
    </>
  );
}
