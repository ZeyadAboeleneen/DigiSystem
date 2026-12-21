import type { Metadata } from "next";
import { Card, Empty, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "ديڤو" };

export default function DivoPage() {
  return (
    <>
      <PageHeader title="ديڤو" subtitle="اسأل عن الفلوس والتجديدات والعملاء — من الداتا الحقيقية بس." />
      <div className="px-5">
        <Card>
          <Empty title="ديڤو لسه بيتجهز" hint="هيشتغل في Phase 4 بعد ما يبقى في داتا حقيقية يجاوب منها." />
        </Card>
      </div>
    </>
  );
}
