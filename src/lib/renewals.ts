import "server-only";
import type { Cycle } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parseDay, todayCairo, toDay } from "@/lib/format";

// Renewal cycles (spec §4.5): every period is its own row, so history is never overwritten.
// A cycle's period starts on its due date; the next cycle starts one month/year later.

const OPEN = ["upcoming", "due", "paid_cost", "collected"] as const;

/** Add one cycle to a date, clamping to month end (31 Jan + 1 month = 28/29 Feb). */
export function nextDueDate(from: Date, cycle: Cycle) {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + (cycle === "monthly" ? 1 : 12);
  const d = from.getUTCDate();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, lastDay)));
}

export async function alertDays() {
  const s = await db.setting.findUnique({ where: { key: "renewal_alert_days" } });
  const n = Number(s?.value ?? 30);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

/** The current open cycle of a renewal (the one with the earliest open due date). */
export function openCycle(renewalId: string) {
  return db.renewalCycle.findFirst({
    where: { renewalId, status: { in: [...OPEN] } },
    orderBy: { dueAt: "asc" },
  });
}

/** Open cycles of active renewals due within the alert window (or overdue). */
export async function dueSoon(limit = 20) {
  const days = await alertDays();
  const horizon = parseDay(todayCairo());
  horizon.setUTCDate(horizon.getUTCDate() + days);

  const cycles = await db.renewalCycle.findMany({
    where: { status: { in: [...OPEN] }, dueAt: { lte: horizon }, renewal: { active: true } },
    include: { renewal: { include: { client: true, asset: true } } },
    orderBy: { dueAt: "asc" },
    take: limit,
  });
  return { days, cycles };
}

/**
 * Close the open cycle and open the next one.
 * Phase 2 links the cycle to its expense (cost) and payment (charge) before this.
 */
export async function markRenewed(renewalId: string) {
  return db.$transaction(async (tx) => {
    const renewal = await tx.renewal.findUniqueOrThrow({ where: { id: renewalId } });
    const current = await tx.renewalCycle.findFirst({
      where: { renewalId, status: { in: [...OPEN] } },
      orderBy: { dueAt: "asc" },
    });
    if (!current) return null;

    await tx.renewalCycle.update({ where: { id: current.id }, data: { status: "settled" } });
    const due = nextDueDate(current.dueAt, renewal.cycle);
    const next = await tx.renewalCycle.upsert({
      where: { renewalId_periodStart: { renewalId, periodStart: due } },
      update: { status: "upcoming" },
      create: { renewalId, periodStart: due, dueAt: due },
    });
    return { settledId: current.id, next };
  });
}

/**
 * Undo "mark renewed" (spec §7.2: undo, don't confirm): drop the untouched next cycle
 * and reopen the one before it. Refuses if the next cycle already has money linked.
 */
export async function undoRenewed(renewalId: string) {
  return db.$transaction(async (tx) => {
    const cycles = await tx.renewalCycle.findMany({
      where: { renewalId },
      orderBy: { dueAt: "desc" },
      take: 2,
      include: { _count: { select: { expenses: true, payments: true, invoices: true } } },
    });
    const [latest, previous] = cycles;
    if (!latest || !previous || previous.status !== "settled") return false;
    const linked = latest._count.expenses + latest._count.payments + latest._count.invoices;
    // "due" too: the daily job may have flagged the new cycle already (a monthly renewal).
    if ((latest.status !== "upcoming" && latest.status !== "due") || linked > 0) return false;

    await tx.notification.deleteMany({ where: { entityId: latest.id } });
    await tx.renewalCycle.delete({ where: { id: latest.id } });
    await tx.renewalCycle.update({ where: { id: previous.id }, data: { status: "upcoming" } });
    return true;
  });
}

/** Move the open cycle to a new due date (editing "next due date"). */
export async function setNextDue(renewalId: string, day: string) {
  const current = await openCycle(renewalId);
  const due = parseDay(day);
  if (!current) {
    await db.renewalCycle.create({ data: { renewalId, periodStart: due, dueAt: due } });
    return;
  }
  if (toDay(current.dueAt) === day) return;
  await db.renewalCycle.update({ where: { id: current.id }, data: { dueAt: due, periodStart: due } });
}

/** Margin per cycle in the shared currency; null when currencies differ (needs FX, Phase 2). */
export function marginOf(r: {
  renewedBy: string;
  costAmount: { toString(): string };
  costCurrency: string;
  clientPrice: { toString(): string };
  clientCurrency: string;
}) {
  if (r.renewedBy !== "digitiva") return null;
  if (r.costCurrency !== r.clientCurrency) return null;
  return { amount: Number(r.clientPrice.toString()) - Number(r.costAmount.toString()), currency: r.clientCurrency };
}
