import type { Cycle } from "@/generated/prisma/client";

// How long each renewal period is, and how early to warn about it (spec §4.5). Pure: no database here.

export const CYCLE_MONTHS: Record<Cycle, number> = { monthly: 1, two_months: 2, quarterly: 3, half_yearly: 6, yearly: 12 };

/** A month's subscription warned about 30 days ahead would always look due, so short periods get a shorter notice. */
const SHORT_NOTICE: Partial<Record<Cycle, number>> = { monthly: 7, two_months: 14, quarterly: 14 };

/** Days of notice for a period. `setting` is the partners' own window: it rules long periods and caps short ones. */
export function noticeDays(cycle: Cycle, setting: number) {
  return Math.min(setting, SHORT_NOTICE[cycle] ?? setting);
}

/** Add one period to a date, clamping to month end (31 Jan + 1 month = 28/29 Feb). */
export function nextDueDate(from: Date, cycle: Cycle) {
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + CYCLE_MONTHS[cycle];
  const d = from.getUTCDate();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, lastDay)));
}

/** How many times a period comes due from `due` up to and including `until`, at most one year's worth. */
export function timesDue(due: Date, cycle: Cycle, until: Date) {
  let n = 0;
  for (let d = due; d <= until && n < 12 / CYCLE_MONTHS[cycle]; d = nextDueDate(d, cycle)) n++;
  return n;
}
