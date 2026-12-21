import Image from "next/image";
import Link from "next/link";
import { Plus, Receipt, RefreshCw, Settings } from "lucide-react";
import { Card, Empty, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";

// Home — spec §7. Phase 0 shows the structure with honest empty states;
// the numbers arrive with wallets (phase 2) and renewals (phase 1).
export default async function HomePage() {
  const partner = await requirePartner();

  return (
    <div className="space-y-5 px-5 pt-5">
      <header className="flex items-center justify-between">
        <Image src="/brand/logo-on-dark.webp" alt="Digitiva" width={480} height={158} priority className="h-auto w-28" />
        <Link
          href="/settings"
          className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold text-muted"
        >
          <Settings size={18} aria-hidden />
          الإعدادات
        </Link>
      </header>

      <p className="text-sm text-muted">أهلاً {partner.name} 👋</p>

      <section
        aria-labelledby="cash-title"
        className="relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-linear-to-br from-blue/40 via-surface to-green/25 p-6"
      >
        <h1 id="cash-title" className="text-sm font-semibold text-paper/80">
          معانا كام دلوقتي
        </h1>
        <p className="mt-2 text-4xl font-bold tracking-tight" aria-describedby="cash-empty">
          —
        </p>
        <p id="cash-empty" className="mt-2 text-xs text-paper/70">
          لسه مفيش محافظ متسجلة. الرصيد هيظهر لما تضيفوا المحافظ ورصيدها الافتتاحي.
        </p>
        <dl className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
          {["الخزنة", "للشركاء", "متاح"].map((label) => (
            <div key={label} className="rounded-xl bg-navy/50 px-2 py-3">
              <dt className="text-paper/70">{label}</dt>
              <dd className="mt-1 text-base font-bold">—</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-3 gap-3">
        <QuickAction href="/money" icon={<Plus size={22} aria-hidden />} label="بيعة سريعة" primary />
        <QuickAction href="/money" icon={<Receipt size={22} aria-hidden />} label="مصروف" />
        <QuickAction href="/clients" icon={<RefreshCw size={22} aria-hidden />} label="تجديد" />
      </div>

      <Card>
        <SectionTitle>تجديدات قربت</SectionTitle>
        <Empty title="مفيش تجديدات متسجلة" hint="أي تجديد ميعاده خلال 30 يوم هيظهر هنا، بالتكلفة والتحصيل جنب بعض." />
      </Card>

      <Card>
        <SectionTitle>الشهر ده</SectionTitle>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {["الإيراد", "المصاريف", "الصافي"].map((label) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 text-lg font-bold">—</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}

function QuickAction({
  href,
  icon,
  label,
  primary = false,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex h-24 flex-col items-center justify-center gap-2 rounded-2xl text-sm font-bold transition active:scale-[0.97] ${
        primary ? "bg-green text-navy" : "border border-line bg-surface text-paper"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}
