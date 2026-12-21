import type { Cycle } from "@/generated/prisma/client";
import { fmt, formatDate, formatMoney, type Lang } from "@/lib/format";
import { num } from "@/lib/money";
import { MIN_COMPARABLES, type PriceStats } from "@/lib/prices";
import type { Dict } from "@/i18n/en";

// Server-rendered: one of these per type / size / currency, picked by the form as you choose.
export function PriceHint({ stats, t, lang, type, size }: { stats: PriceStats; t: Dict; lang: Lang; type: string; size: string }) {
  const p = t.engagements.prices;
  if (!stats.enough)
    return (
      <p className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-muted">
        {fmt(p.notEnough, { count: stats.count, min: MIN_COMPARABLES })}
      </p>
    );

  const money = (v: number) => formatMoney(num(v), stats.currency, lang);
  const row = (label: string, value: string) => (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="text-muted">{label}</dt>
      <dd className="text-end font-semibold">{value}</dd>
    </div>
  );
  return (
    <section className="rounded-2xl border border-blue/40 bg-blue/10 px-4 py-3 text-sm">
      <h3 className="font-bold">{p.title}</h3>
      <p className="mb-2 text-xs text-muted">
        {fmt(p.basis, {
          count: stats.count,
          type: t.enums.engagementType[type as keyof typeof t.enums.engagementType] ?? type,
          size: size ? (t.enums.engagementSize[size as keyof typeof t.enums.engagementSize] ?? size) : p.noSize,
          currency: t.enums.currency[stats.currency],
        })}
      </p>
      <dl>
        {row(p.median, money(stats.median))}
        {row(p.range, `${money(stats.min)} – ${money(stats.max)}`)}
        {row(p.latest, `${money(stats.latest.price)} · ${fmt(p.latestOn, { title: stats.latest.title, date: formatDate(stats.latest.on, lang) })}`)}
        {stats.renewal &&
          row(p.renewal, fmt(p.perCycle, { amount: money(stats.renewal.median), cycle: t.enums.cycle[stats.renewal.cycle as Cycle] }))}
      </dl>
      <p className="mt-2 text-xs text-muted">{p.note}</p>
    </section>
  );
}
