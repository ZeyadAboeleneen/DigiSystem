import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { logout } from "./actions";

export const metadata: Metadata = { title: "الإعدادات" };

export default async function SettingsPage() {
  const me = await requirePartner();
  const [partners, business] = await Promise.all([
    db.partner.findMany({ orderBy: { name: "asc" } }),
    db.setting.findUnique({ where: { key: "business" } }),
  ]);
  const biz = (business?.value ?? {}) as Record<string, string>;

  return (
    <>
      <PageHeader title="الإعدادات" />
      <div className="space-y-4 px-5">
        <Card>
          <SectionTitle>الشركاء</SectionTitle>
          <ul className="divide-y divide-line">
            {partners.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-3">
                <span className="font-semibold">
                  {p.name}
                  {p.id === me.id && <span className="ms-2 text-xs text-green-tint">(انت)</span>}
                </span>
                <span dir="ltr" className="text-xs text-muted">
                  {p.email}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <SectionTitle>بيانات الشركة</SectionTitle>
          <dl className="space-y-2 text-sm">
            {[
              ["الاسم", biz.name],
              ["العنوان", biz.address],
              ["واتساب", biz.phone],
              ["الإيميل", biz.email],
              ["الموقع", biz.site],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted">{label}</dt>
                <dd className="text-end">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <form action={logout}>
          <button
            type="submit"
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-line text-sm font-bold text-danger"
          >
            <LogOut size={18} aria-hidden />
            تسجيل الخروج من الجهاز ده
          </button>
        </form>
      </div>
    </>
  );
}
