import Image from "next/image";
import Link from "next/link";
import { Plus, RefreshCw, Server, Settings } from "lucide-react";
import { RenewalCard } from "@/components/renewal-card";
import { RenewedNotice } from "@/components/renewed-notice";
import { Card, Empty, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { fmt } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { dueSoon } from "@/lib/renewals";

// Home — spec §7. Due soon is live from Phase 1; cash and month figures arrive with
// wallets and payments in Phase 2, and until then show "—" rather than invented numbers.
export default async function HomePage({ searchParams }: { searchParams: Promise<{ renewed?: string; next?: string }> }) {
  const partner = await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const h = t.home;
  const { days, cycles } = await dueSoon(8);

  return (
    <div className="space-y-5 px-5 pt-5">
      <header className="flex items-center justify-between">
        <Image src="/brand/logo-on-dark.webp" alt="Digitiva" width={480} height={158} priority className="h-auto w-28" />
        <Link
          href="/settings"
          className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold text-muted"
        >
          <Settings size={18} aria-hidden />
          {t.nav.settings}
        </Link>
      </header>

      <p className="text-sm text-muted">{fmt(h.hello, { name: partner.name })}</p>

      <section
        aria-labelledby="cash-title"
        className="relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-linear-to-br from-blue/40 via-surface to-green/25 p-6"
      >
        <h1 id="cash-title" className="text-sm font-semibold text-paper/80">
          {h.cashTitle}
        </h1>
        <p className="mt-2 text-4xl font-bold tracking-tight" aria-describedby="cash-empty">
          {t.app.none}
        </p>
        <p id="cash-empty" className="mt-2 text-xs text-paper/70">
          {h.cashEmpty}
        </p>
        <dl className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
          {[h.treasury, h.owedPartners, h.free].map((label) => (
            <div key={label} className="rounded-xl bg-navy/50 px-2 py-3">
              <dt className="text-paper/70">{label}</dt>
              <dd className="mt-1 text-base font-bold">{t.app.none}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-3 gap-3">
        <QuickAction href="/clients/new" icon={<Plus size={22} aria-hidden />} label={h.newClient} primary />
        <QuickAction href="/renewals/new" icon={<RefreshCw size={22} aria-hidden />} label={h.newRenewal} />
        <QuickAction href="/settings/servers" icon={<Server size={22} aria-hidden />} label={h.servers} />
      </div>

      <RenewedNotice renewalId={sp.renewed} next={sp.next} back="/" t={t} lang={lang} />

      <Card>
        <SectionTitle
          action={
            <Link href="/renewals" className="text-xs font-semibold text-blue-tint">
              {t.app.seeAll}
            </Link>
          }
        >
          {h.dueSoon}
        </SectionTitle>
        {cycles.length === 0 ? (
          <Empty title={fmt(h.dueSoonEmpty, { days })} hint={h.dueSoonEmptyHint} />
        ) : (
          <div className="space-y-3">
            {cycles.map((c) => (
              <RenewalCard key={c.id} r={{ ...c.renewal, dueAt: c.dueAt }} t={t} lang={lang} alertDays={days} back="/" />
            ))}
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle>{h.thisMonth}</SectionTitle>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[h.revenue, h.expenses, h.net].map((label) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 text-lg font-bold">{t.app.none}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-center text-xs text-muted">{h.moneyLater}</p>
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
      className={`flex h-24 flex-col items-center justify-center gap-2 rounded-2xl px-1 text-center text-sm font-bold transition active:scale-[0.97] ${
        primary ? "bg-green text-navy" : "border border-line bg-surface text-paper"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}
