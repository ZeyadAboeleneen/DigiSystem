import "server-only";
import type { Currency, Cycle, EngagementSize, EngagementType } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { pi } from "@/lib/money";

// Price intelligence (spec §4.13). Past engagements of the same type, size and currency
// are the only source. Fewer than MIN_COMPARABLES → "not enough data" and no number at all.
// Nothing is converted between currencies and nothing is interpolated.

export const MIN_COMPARABLES = 3;

export type PriceStats =
  | { enough: false; count: number }
  | {
      enough: true;
      count: number;
      currency: Currency;
      /** All amounts are integer piasters/cents. */
      median: number;
      min: number;
      max: number;
      latest: { price: number; on: Date; title: string };
      /** The usual renewal sold with this kind of job, only when MIN_COMPARABLES renewals agree on a cycle. */
      renewal: { median: number; cycle: Cycle; count: number } | null;
    };

/** Median of integer amounts; for an even count, the lower of the two middle values (stays a real price). */
function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
}

type Row = {
  type: EngagementType;
  size: EngagementSize | null;
  currency: Currency;
  price: { toString(): string };
  occurredOn: Date;
  title: string;
  renewals: { clientPrice: { toString(): string }; clientCurrency: Currency; cycle: Cycle; renewedBy: string }[];
};

function statsOf(rows: Row[], currency: Currency): PriceStats {
  if (rows.length < MIN_COMPARABLES) return { enough: false, count: rows.length };
  const prices = rows.map((r) => pi(r.price));
  const latestRow = rows.reduce((a, b) => (b.occurredOn > a.occurredOn ? b : a));

  // Renewals charged to the client, same currency, grouped by cycle; the biggest group wins.
  const byCycle = new Map<Cycle, number[]>();
  for (const r of rows)
    for (const n of r.renewals) {
      if (n.clientCurrency !== currency || pi(n.clientPrice) <= 0) continue;
      byCycle.set(n.cycle, [...(byCycle.get(n.cycle) ?? []), pi(n.clientPrice)]);
    }
  const top = [...byCycle.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const renewal = top && top[1].length >= MIN_COMPARABLES ? { median: median(top[1]), cycle: top[0], count: top[1].length } : null;

  return {
    enough: true,
    count: rows.length,
    currency,
    median: median(prices),
    min: Math.min(...prices),
    max: Math.max(...prices),
    latest: { price: pi(latestRow.price), on: latestRow.occurredOn, title: latestRow.title },
    renewal,
  };
}

const include = {
  renewals: { select: { clientPrice: true, clientCurrency: true, cycle: true, renewedBy: true } },
} as const;
// Leads were never sold and cancelled jobs never paid: neither is a real price.
const sold = { status: { in: ["in_progress", "delivered"] as ("in_progress" | "delivered")[] } };

/** Comparables for one type / size / currency. A missing size compares with other jobs that have no size. */
export async function priceStats(type: EngagementType, size: EngagementSize | null, currency: Currency) {
  const rows = await db.engagement.findMany({
    where: { ...sold, type, size, currency, price: { gt: 0 } },
    select: { type: true, size: true, currency: true, price: true, occurredOn: true, title: true, renewals: include.renewals },
  });
  return statsOf(rows, currency);
}

export const priceKey = (type: string, size: string, currency: string) => `${type}|${size}|${currency}`;

/** Every combination at once, for the new-job form (one query, bucketed in memory). */
export async function allPriceStats() {
  const rows = await db.engagement.findMany({
    where: { ...sold, price: { gt: 0 } },
    select: { type: true, size: true, currency: true, price: true, occurredOn: true, title: true, renewals: include.renewals },
  });
  const buckets = new Map<string, Row[]>();
  for (const r of rows) {
    const k = priceKey(r.type, r.size ?? "", r.currency);
    buckets.set(k, [...(buckets.get(k) ?? []), r]);
  }
  return (type: string, size: string, currency: Currency) => statsOf(buckets.get(priceKey(type, size, currency)) ?? [], currency);
}
