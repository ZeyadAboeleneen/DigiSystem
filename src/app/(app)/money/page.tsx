import type { Metadata } from "next";
import { Card, Empty, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "الفلوس" };

export default function MoneyPage() {
  return (
    <>
      <PageHeader title="الفلوس" subtitle="الدفعات والمصاريف والخزنة وتقفيل الشهر." />
      <div className="px-5">
        <Card>
          <Empty title="لسه مفيش حركات" hint="المحافظ والدفعات والمصاريف وتقفيل الشهر جايين في Phase 2." />
        </Card>
      </div>
    </>
  );
}
