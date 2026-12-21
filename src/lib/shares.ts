import "server-only";
import { db } from "@/lib/db";
import { todayCairo } from "@/lib/format";
import { addMonths, currentMonth, monthOf } from "@/lib/money";

/** The first month whose shares can still change: the month after the last closed one. */
export async function firstOpenMonth() {
  const last = await db.monthClose.findFirst({ where: { reopenedAt: null }, orderBy: { month: "desc" } });
  return last ? addMonths(monthOf(last.month), 1) : "0000-01";
}

/** Months offered on the shares screen: from the first open one (at most 2 back) to 3 ahead. */
export async function shareMonths() {
  const now = currentMonth();
  const open = await firstOpenMonth();
  const from = open > addMonths(now, -2) ? open : addMonths(now, -2);
  const to = addMonths(now, 3) > from ? addMonths(now, 3) : from;
  const out: string[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}

/** Partners who are still active today: the ones a weight can be set for. */
export function shareablePartners() {
  const today = new Date(`${todayCairo()}T00:00:00Z`);
  return db.partner.findMany({ where: { OR: [{ activeTo: null }, { activeTo: { gt: today } }] }, orderBy: { name: "asc" } });
}
