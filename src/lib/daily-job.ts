import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { daysFromToday, parseDay, todayCairo, toDay } from "@/lib/format";
import { invoicePaid, overdueGraceDays } from "@/lib/invoices";
import { addMonths, closeGate, closeOf, currentMonth, latestFx, monthFigures, pi } from "@/lib/money";
import { pushPending } from "@/lib/push";
import { dueFollowUps } from "@/lib/offers";
import { alertDays } from "@/lib/renewals";
import { JOB_STATUS } from "@/lib/schemas";

// The daily check (spec §8), run at 09:00 Africa/Cairo. Each notification is created once per
// item per cycle: the (kind, entity_id, cycle_key) unique key makes re-running it harmless.

const OPEN = ["upcoming", "due", "paid_cost", "collected"] as const;
const QUIET_DAYS = 90;
const LAST_RUN_KEY = "daily_job_last_run";

type New = {
  kind: string;
  entityType: string;
  entityId: string;
  cycleKey: string;
  dueAt?: Date | null;
  href: string;
  data: Prisma.InputJsonValue;
};

/** Create it unless this item already has one for this cycle. Returns true when it is new. */
async function raise(n: New) {
  const res = await db.notification.createMany({ data: [n], skipDuplicates: true });
  return res.count > 0;
}

/** Reminders 30, 14, 7 and 1 days out (and the alert window itself if it's set to something else). */
function bucketFor(daysLeft: number, window: number) {
  const marks = [...new Set([window, 30, 14, 7, 1])].filter((d) => d <= window).sort((a, b) => a - b);
  return marks.find((m) => daysLeft <= m) ?? null;
}

async function renewals(created: string[]) {
  const window = await alertDays();
  const horizon = parseDay(todayCairo());
  horizon.setUTCDate(horizon.getUTCDate() + window);
  const cycles = await db.renewalCycle.findMany({
    where: { status: { in: [...OPEN] }, dueAt: { lte: horizon }, renewal: { active: true } },
    include: { renewal: { include: { client: { select: { name: true } } } } },
  });

  for (const c of cycles) {
    const r = c.renewal;
    const days = daysFromToday(c.dueAt);
    // Inside the window an untouched cycle becomes "due" (spec §4.5).
    if (c.status === "upcoming") await db.renewalCycle.update({ where: { id: c.id }, data: { status: "due" } });

    const data = {
      name: r.name,
      client: r.client?.name ?? null,
      renewedBy: r.renewedBy,
      cost: Number(r.costAmount.toString()),
      costCurrency: r.costCurrency,
      price: Number(r.clientPrice.toString()),
      priceCurrency: r.clientCurrency,
      days,
    };
    const href = `/renewals/${r.id}`;
    if (days < 0) {
      if (await raise({ kind: "renewal_overdue", entityType: "renewal_cycle", entityId: c.id, cycleKey: "overdue", dueAt: c.dueAt, href, data })) created.push("renewal_overdue");
    } else {
      const bucket = bucketFor(days, window);
      if (bucket === null) continue;
      if (await raise({ kind: "renewal_due", entityType: "renewal_cycle", entityId: c.id, cycleKey: `d${bucket}`, dueAt: c.dueAt, href, data })) created.push("renewal_due");
    }
    await db.renewalCycle.update({ where: { id: c.id }, data: { notifiedAt: new Date() } });
  }
}

async function invoices(created: string[]) {
  const grace = await overdueGraceDays();
  const cutoff = parseDay(todayCairo());
  cutoff.setUTCDate(cutoff.getUTCDate() - grace);
  const [list, fx] = await Promise.all([
    db.invoice.findMany({
      where: { status: "issued", dueAt: { lt: cutoff } },
      include: {
        client: { select: { name: true } },
        payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } },
      },
    }),
    latestFx(),
  ]);
  for (const inv of list) {
    const left = pi(inv.total) - invoicePaid(inv, inv.payments, fx?.rate ?? null);
    if (left <= 0) continue;
    const data = { number: inv.number, client: inv.client.name, left: left / 100, currency: inv.currency, days: -daysFromToday(inv.dueAt) };
    if (await raise({ kind: "invoice_overdue", entityType: "invoice", entityId: inv.id, cycleKey: "overdue", dueAt: inv.dueAt, href: `/invoices/${inv.id}`, data })) created.push("invoice_overdue");
  }
}

/** A server costs more per month than its hosted clients are charged (both in EGP at the latest rate). */
async function servers(created: string[]) {
  const fx = await latestFx();
  const toEgp = (amount: number, currency: string) => (currency === "EGP" ? amount : fx ? amount * fx.rate : null);
  const list = await db.server.findMany({ include: { renewals: { where: { active: true, renewedBy: "digitiva" } } } });
  const month = currentMonth();
  for (const s of list) {
    const cost = toEgp(Number(s.monthlyCost.toString()), s.costCurrency);
    if (!cost || cost <= 0) continue;
    let charged = 0;
    let priced = true;
    for (const r of s.renewals) {
      const monthly = toEgp(Number(r.clientPrice.toString()) / (r.cycle === "yearly" ? 12 : 1), r.clientCurrency);
      if (monthly === null) priced = false;
      else charged += monthly;
    }
    if (!priced || charged >= cost) continue;
    const data = { name: s.name, cost: Math.round(cost), charged: Math.round(charged) };
    if (await raise({ kind: "server_losing", entityType: "server", entityId: s.id, cycleKey: month, href: `/settings/servers/${s.id}`, data })) created.push("server_losing");
  }
}

/** Active clients with no new job and no payment in 90 days. Fires again only after new activity. */
async function quietClients(created: string[]) {
  const clients = await db.client.findMany({
    where: { status: "active" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      engagements: { where: { status: { in: [...JOB_STATUS] } }, select: { occurredOn: true }, orderBy: { occurredOn: "desc" }, take: 1 },
      payments: { where: { deletedAt: null }, select: { receivedAt: true }, orderBy: { receivedAt: "desc" }, take: 1 },
    },
  });
  for (const c of clients) {
    const dates = [c.engagements[0]?.occurredOn, c.payments[0]?.receivedAt].filter(Boolean) as Date[];
    if (dates.length === 0) continue; // nothing recorded yet: not "quiet", just new
    const last = new Date(Math.max(...dates.map((d) => d.getTime())));
    const days = -daysFromToday(last);
    if (days < QUIET_DAYS) continue;
    if (await raise({ kind: "client_quiet", entityType: "client", entityId: c.id, cycleKey: toDay(last), href: `/clients/${c.id}`, data: { name: c.name, days } })) created.push("client_quiet");
  }
}

/** Possible clients to talk to again today. Moving the day on makes a new reminder. */
async function followUps(created: string[]) {
  for (const e of await dueFollowUps()) {
    const data = { client: e.client.name, title: e.title, price: Number(e.price.toString()), currency: e.currency };
    if (await raise({ kind: "follow_up", entityType: "engagement", entityId: e.id, cycleKey: toDay(e.followUpAt!), dueAt: e.followUpAt, href: `/offers/${e.id}`, data })) created.push("follow_up");
  }
}

/** Last month still open by the 3rd (only if it had money in it and nothing earlier blocks it). */
async function monthClose(created: string[]) {
  if (Number(todayCairo().slice(8, 10)) < 3) return;
  const last = addMonths(currentMonth(), -1);
  const [close, figures] = await Promise.all([closeOf(last), monthFigures(last)]);
  if (close && !close.reopenedAt) return;
  if (figures.revenue === 0 && figures.expenses === 0) return;
  const gate = await closeGate(last);
  const month = gate.ok ? last : (gate.month ?? last);
  if (await raise({ kind: "month_not_closed", entityType: "month", entityId: month, cycleKey: "open", href: `/money/close/${month}`, data: { month } })) created.push("month_not_closed");
}

export async function runDailyJob() {
  const created: string[] = [];
  await renewals(created);
  await invoices(created);
  await servers(created);
  await quietClients(created);
  await followUps(created);
  await monthClose(created);
  // A push problem (bad keys, no network) must not undo the check: the alerts are saved in the app already.
  const push = await pushPending().catch((err) => {
    console.error("push failed", err);
    return { sent: 0, failed: true as const };
  });
  const now = { day: todayCairo(), at: new Date().toISOString(), created: created.length };
  await db.setting.upsert({ where: { key: LAST_RUN_KEY }, update: { value: now }, create: { key: LAST_RUN_KEY, value: now } });
  return { created: created.length, kinds: created, push };
}

export async function lastDailyRun() {
  const s = await db.setting.findUnique({ where: { key: LAST_RUN_KEY } });
  return (s?.value ?? null) as { day: string; at: string; created: number } | null;
}
