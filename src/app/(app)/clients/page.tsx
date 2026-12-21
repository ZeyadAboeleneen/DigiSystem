import type { Metadata } from "next";
import { Card, Empty, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "العملاء" };

export default function ClientsPage() {
  return (
    <>
      <PageHeader title="العملاء" subtitle="كل عميل وشغله وأصوله وفلوسه في مكان واحد." />
      <div className="px-5">
        <Card>
          <Empty title="لسه مفيش عملاء" hint="إضافة العملاء والشغل والأصول جاية في Phase 1." />
        </Card>
      </div>
    </>
  );
}
