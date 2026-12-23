import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { db } from "@/lib/db";
import { daysFromToday, parseDay, todayCairo, toDay } from "@/lib/format";
import { invoicePaid } from "@/lib/invoices";
import {
  cashPosition,
  clientOutstanding,
  closeOf,
  currentMonth,
  isMonthKey,
  latestFx,
  monthFigures,
  monthRange,
  num,
  paidToward,
  pi,
} from "@/lib/money";
import { priceStats } from "@/lib/prices";
import { CYCLE_MONTHS } from "@/lib/cycles";
import { alertDays } from "@/lib/renewals";
import { ENGAGEMENT_SIZES, ENGAGEMENT_TYPES, JOB_STATUS } from "@/lib/schemas";
import { searchTokens } from "@/lib/text";

// DIVO's tool layer (spec §4.14): read-only views of the same database the screens use.
// Nothing here writes. Every number DIVO says must come from one of these results,
// so each tool returns plain amounts with their currency and says when something is unknown.

type Dec = { toString(): string } | number | null | undefined;
const money = (d: Dec, currency: string) => ({ amount: num(pi(d)), currency });
const egp = (piasters: number) => ({ amount: num(piasters), currency: "EGP" });
const day = (d: Date | null | undefined) => (d ? toDay(d) : null);

type ToolDef<S extends z.ZodType, R = unknown> = {
  description: string;
  input: S;
  schema: Anthropic.Tool.InputSchema;
  /** me: the partner asking. Partner accounts are private, so a tool may only return this one's. */
  run: (input: z.infer<S>, me: { id: string }) => Promise<R>;
};
const tool = <S extends z.ZodType, R>(t: ToolDef<S, R>) => t;
const noInput = { type: "object" as const, properties: {}, required: [], additionalProperties: false };

const TOOLS = {
  cash_position: tool({
    description:
      "How much money Digitiva has right now: every wallet's balance, the total in EGP, the treasury, what is owed to partners in total, what is free, and the balance of the partner who is asking. Use for 'how much do we have' / 'معانا كام'.",
    input: z.object({}),
    schema: noInput,
    run: async (_, me) => {
      const c = await cashPosition();
      const mine = c.partners.find((p) => p.id === me.id);
      return {
        wallets: c.wallets.map((w) => ({ name: w.name, kind: w.kind, ...money(num(w.balance), w.currency) })),
        totals_by_currency: { EGP: num(c.byCurrency.EGP), USD: num(c.byCurrency.USD) },
        usd_to_egp_rate: c.fx ? { rate: c.fx.rate, as_of: day(c.fx.date) } : null,
        usd_not_priced: c.usdUnpriced,
        total_egp: egp(c.total),
        treasury: egp(c.treasury),
        owed_to_partners: egp(c.owed),
        free: egp(c.free),
        your_own_account: mine ? { owed_to_you: egp(mine.balance), you_owe_treasury: egp(mine.owesTreasury) } : null,
        other_partners_accounts: "private: not available to you",
        rule: "total_egp = treasury + owed_to_partners + free",
      };
    },
  }),

  month_summary: tool({
    description:
      "Money for one month: revenue (payments received), expenses, net, treasury purchases, whether the month is closed, and the payments received. Use for 'how much did we make this month'. Months are YYYY-MM; leave it out for the current month.",
    input: z.object({ month: z.string().optional() }),
    schema: {
      type: "object",
      properties: { month: { type: "string", description: "YYYY-MM. Omit for the current month." } },
      required: [],
      additionalProperties: false,
    },
    run: async ({ month }) => {
      const m = month ?? currentMonth();
      if (!isMonthKey(m)) return { error: "month must be YYYY-MM" };
      const { start, end } = monthRange(m);
      const [f, close, payments] = await Promise.all([
        monthFigures(m),
        closeOf(m),
        db.payment.findMany({
          where: { deletedAt: null, receivedAt: { gte: start, lte: end } },
          include: { client: { select: { name: true } }, engagement: { select: { title: true } } },
          orderBy: { receivedAt: "desc" },
          take: 30,
        }),
      ]);
      return {
        month: m,
        is_current_month: m === currentMonth(),
        revenue: egp(f.revenue),
        expenses: egp(f.expenses),
        of_which_transfer_fees: egp(f.feeEgp),
        net: egp(f.net),
        treasury_purchases: egp(f.treasuryPurchases),
        closed: Boolean(close && !close.reopenedAt),
        payments: payments.map((p) => ({
          client: p.client.name,
          for: p.engagement?.title ?? null,
          ...money(p.amount, p.currency),
          egp: num(pi(p.amountEgp)),
          on: day(p.receivedAt),
        })),
        payments_listed: payments.length,
      };
    },
  }),

  renewals_due: tool({
    description:
      "Renewals (domains, hosting, subscriptions) whose current cycle is overdue or due within the next N days, soonest first. Use for 'which renewals are due' / 'what renews next month'. Leave days out to use the app's alert window.",
    input: z.object({ days: z.number().int().min(1).max(400).optional() }),
    schema: {
      type: "object",
      properties: { days: { type: "integer", description: "Look this many days ahead (1–400)." } },
      required: [],
      additionalProperties: false,
    },
    run: async ({ days }) => {
      const window = days ?? (await alertDays());
      const horizon = parseDay(todayCairo());
      horizon.setUTCDate(horizon.getUTCDate() + window);
      const cycles = await db.renewalCycle.findMany({
        where: { status: { in: ["upcoming", "due", "paid_cost", "collected"] }, dueAt: { lte: horizon }, renewal: { active: true } },
        include: { renewal: { include: { client: { select: { name: true } }, asset: { select: { name: true } }, server: { select: { name: true } } } } },
        orderBy: { dueAt: "asc" },
        take: 60,
      });
      return {
        today: todayCairo(),
        looking_ahead_days: window,
        count: cycles.length,
        renewals: cycles.map((c) => ({
          name: c.renewal.name,
          vendor: c.renewal.vendor,
          client: c.renewal.client?.name ?? null,
          asset: c.renewal.asset?.name ?? null,
          server: c.renewal.server?.name ?? null,
          due: day(c.dueAt),
          days_left: daysFromToday(c.dueAt),
          cycle_status: c.status,
          renewed_by: c.renewal.renewedBy,
          every: c.renewal.cycle,
          our_cost: money(c.renewal.costAmount, c.renewal.costCurrency),
          client_price: money(c.renewal.clientPrice, c.renewal.clientCurrency),
        })),
      };
    },
  }),

  who_owes: tool({
    description:
      "Clients who have not paid in full: the balance left on their live jobs (in progress or delivered), per currency, plus issued invoices that are not fully paid. Use for 'who has not paid'.",
    input: z.object({}),
    schema: noInput,
    run: async () => {
      const [owed, invoices, fx] = await Promise.all([
        clientOutstanding(),
        db.invoice.findMany({
          where: { status: "issued" },
          include: { client: { select: { name: true } }, payments: { where: { deletedAt: null } } },
          orderBy: { dueAt: "asc" },
        }),
        latestFx(),
      ]);
      const names = new Map(
        (await db.client.findMany({ where: { id: { in: [...owed.keys()] } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]),
      );
      const clients = [...owed.entries()]
        .map(([id, o]) => ({ client: names.get(id) ?? id, EGP: num(o.EGP), USD: num(o.USD) }))
        .sort((a, b) => b.EGP - a.EGP || b.USD - a.USD);
      const today = todayCairo();
      return {
        today,
        clients_with_balance: clients,
        totals: { EGP: clients.reduce((s, c) => s + c.EGP, 0), USD: clients.reduce((s, c) => s + c.USD, 0) },
        unpaid_invoices: invoices
          .map((i) => {
            const left = pi(i.total) - invoicePaid(i, i.payments, fx?.rate ?? null);
            return { number: i.number, client: i.client.name, left: { amount: num(left), currency: i.currency }, due: day(i.dueAt), overdue: toDay(i.dueAt) < today, left_p: left };
          })
          .filter((i) => i.left_p > 0)
          .map(({ left_p: _, ...i }) => i),
      };
    },
  }),

  find_client: tool({
    description:
      "Look up clients by name, company, phone or email (Arabic or English, forgiving spelling). Returns each match's jobs with prices and what is paid, what is left, their websites/assets, renewals and last payment.",
    input: z.object({ query: z.string().min(1).max(100) }),
    schema: {
      type: "object",
      properties: { query: { type: "string", description: "Part of the client's name, company, phone or email." } },
      required: ["query"],
      additionalProperties: false,
    },
    run: async ({ query }) => {
      const tokens = searchTokens(query);
      if (!tokens.length) return { matches: [] };
      const [clients, fx] = await Promise.all([
        db.client.findMany({
          where: { AND: tokens.map((tok) => ({ searchText: { contains: tok } })) },
          include: {
            engagements: { include: { payments: { where: { deletedAt: null } } }, orderBy: { occurredOn: "desc" } },
            assets: { include: { server: { select: { name: true } } } },
            renewals: { where: { active: true }, include: { cycles: { where: { status: { in: ["upcoming", "due", "paid_cost", "collected"] } }, orderBy: { dueAt: "asc" }, take: 1 } } },
            payments: { where: { deletedAt: null }, orderBy: { receivedAt: "desc" }, take: 1 },
          },
          take: 5,
        }),
        latestFx(),
      ]);
      return {
        matches: clients.map((c) => ({
          name: c.name,
          company: c.company,
          status: c.status,
          phone: c.phone,
          first_work: day(c.firstWorkAt),
          jobs: c.engagements.filter((e) => (JOB_STATUS as readonly string[]).includes(e.status)).map((e) => {
            const paid = paidToward(e, e.payments, fx?.rate ?? null);
            return {
              title: e.title,
              type: e.type,
              size: e.size,
              status: e.status,
              sold_on: day(e.occurredOn),
              price: money(e.price, e.currency),
              paid: { amount: num(paid), currency: e.currency },
              left: { amount: num(Math.max(0, pi(e.price) - paid)), currency: e.currency },
            };
          }),
          // Not sold: never add these to what the client owes or to revenue.
          offers_not_agreed: c.engagements
            .filter((e) => !(JOB_STATUS as readonly string[]).includes(e.status))
            .map((e) => ({ title: e.title, step: e.status, offered_price: Number(e.price.toString()) > 0 ? money(e.price, e.currency) : null, offered_subscription: e.subPrice && e.subCycle ? { ...money(e.subPrice, e.currency), every: e.subCycle } : null, follow_up: day(e.followUpAt) })),
          assets: c.assets.map((a) => ({ name: a.name, kind: a.kind, url: a.url, status: a.status, server: a.server?.name ?? null })),
          renewals: c.renewals.map((r) => ({
            name: r.name,
            every: r.cycle,
            renewed_by: r.renewedBy,
            client_price: money(r.clientPrice, r.clientCurrency),
            next_due: day(r.cycles[0]?.dueAt),
          })),
          last_payment: c.payments[0] ? { ...money(c.payments[0].amount, c.payments[0].currency), on: day(c.payments[0].receivedAt) } : null,
        })),
        more_may_exist: clients.length === 5,
      };
    },
  }),

  counts: tool({
    description: "How many clients (not archived), jobs in progress, jobs delivered and offers not agreed yet there are. Use for 'how many clients do we have'.",
    input: z.object({}),
    schema: noInput,
    run: async () => {
      const [clients, jobs] = await Promise.all([
        db.client.count({ where: { status: { not: "archived" } } }),
        db.engagement.groupBy({ by: ["status"], _count: true }),
      ]);
      const of = (...s: string[]) => jobs.filter((j) => s.includes(j.status)).reduce((n, j) => n + j._count, 0);
      return { clients, jobs_in_progress: of("in_progress"), jobs_delivered: of("delivered"), offers_open: of("lead", "offer_sent") };
    },
  }),

  servers: tool({
    description:
      "Servers: provider, IP, region, monthly cost, every site/asset hosted on each (with its client), and the active renewals charged on it, with monthly cost vs. monthly charged. Give a name to see one server ('show me everything on server X'), or leave it out to list all.",
    input: z.object({ name: z.string().max(100).optional() }),
    schema: {
      type: "object",
      properties: { name: { type: "string", description: "Part of the server's name, provider or IP." } },
      required: [],
      additionalProperties: false,
    },
    run: async ({ name }) => {
      const q = name?.trim();
      const [list, fx] = await Promise.all([
        db.server.findMany({
          where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { provider: { contains: q, mode: "insensitive" } }, { ip: { contains: q } }] } : undefined,
          include: {
            assets: { include: { client: { select: { name: true } } } },
            renewals: { where: { active: true }, include: { client: { select: { name: true } } } },
          },
          orderBy: { name: "asc" },
        }),
        latestFx(),
      ]);
      const toEgp = (p: number, currency: string) => (currency === "EGP" ? p : fx ? Math.round(p * fx.rate) : null);
      return {
        usd_to_egp_rate: fx?.rate ?? null,
        servers: list.map((s) => {
          let charged = 0;
          let unpriced = false;
          for (const r of s.renewals) {
            if (r.renewedBy !== "digitiva") continue;
            const m = toEgp(Math.round(pi(r.clientPrice) / CYCLE_MONTHS[r.cycle]), r.clientCurrency);
            if (m === null) unpriced = true;
            else charged += m;
          }
          const cost = toEgp(pi(s.monthlyCost), s.costCurrency);
          return {
            name: s.name,
            provider: s.provider,
            ip: s.ip,
            region: s.region,
            notes: s.notes,
            monthly_cost: money(s.monthlyCost, s.costCurrency),
            hosted: s.assets.map((a) => ({ name: a.name, kind: a.kind, url: a.url, status: a.status, client: a.client.name })),
            renewals: s.renewals.map((r) => ({
              name: r.name,
              client: r.client?.name ?? null,
              every: r.cycle,
              renewed_by: r.renewedBy,
              client_price: money(r.clientPrice, r.clientCurrency),
            })),
            monthly_charged_egp: unpriced ? null : num(charged),
            monthly_cost_egp: cost === null ? null : num(cost),
            note: unpriced || cost === null ? "Some amounts are in USD and there is no exchange rate, so the comparison is unknown." : undefined,
          };
        }),
      };
    },
  }),

  price_suggestion: tool({
    description:
      "Past prices for a kind of job, from sold jobs of the same type, size and currency only. Returns median, range, most recent and usual renewal, or 'not enough data' when there are fewer than 3. Use for 'suggest a price for a website like this'. If the user gave no size, ask or use null (jobs with no size).",
    input: z.object({
      type: z.enum(ENGAGEMENT_TYPES),
      size: z.enum(ENGAGEMENT_SIZES).nullable(),
      currency: z.enum(["EGP", "USD"]),
    }),
    schema: {
      type: "object",
      properties: {
        type: { type: "string", enum: [...ENGAGEMENT_TYPES] },
        size: { anyOf: [{ type: "string", enum: [...ENGAGEMENT_SIZES] }, { type: "null" }] },
        currency: { type: "string", enum: ["EGP", "USD"] },
      },
      required: ["type", "size", "currency"],
      additionalProperties: false,
    },
    run: async ({ type, size, currency }) => {
      const s = await priceStats(type, size, currency);
      if (!s.enough) return { enough_data: false as const, comparables: s.count, needed: 3, instruction: "Say there is not enough data and suggest no number." };
      return {
        enough_data: true as const,
        comparables: s.count,
        median: { amount: num(s.median), currency },
        range: { min: num(s.min), max: num(s.max), currency },
        most_recent: { amount: num(s.latest.price), currency, on: day(s.latest.on), title: s.latest.title },
        usual_renewal: s.renewal ? { amount: num(s.renewal.median), currency, every: s.renewal.cycle, from: s.renewal.count } : null,
      };
    },
  }),
};

export type DivoToolName = keyof typeof TOOLS;

/** Tool definitions for the Messages API, in a fixed order so the prompt cache holds. */
export const divoTools: Anthropic.Tool[] = (Object.keys(TOOLS) as DivoToolName[]).map((name) => ({
  name,
  description: TOOLS[name].description,
  input_schema: TOOLS[name].schema,
  strict: true,
}));

/** The same tools for our own code (divo-local.ts): typed results, and a failure throws. */
export function divoData<K extends DivoToolName>(name: K, input: z.input<(typeof TOOLS)[K]["input"]>, me: { id: string }) {
  const t = TOOLS[name] as unknown as ToolDef<z.ZodType>;
  return t.run(t.input.parse(input), me) as ReturnType<(typeof TOOLS)[K]["run"]>;
}

/** Run one tool call. Bad input or a failure comes back as an error result, never a throw. */
export async function runDivoTool(name: string, input: unknown, me: { id: string }): Promise<{ content: string; isError: boolean }> {
  const t = (TOOLS as unknown as Record<string, ToolDef<z.ZodType>>)[name];
  if (!t) return { content: `Unknown tool: ${name}`, isError: true };
  const parsed = t.input.safeParse(input ?? {});
  if (!parsed.success) return { content: `Invalid input: ${parsed.error.message}`, isError: true };
  try {
    return { content: JSON.stringify(await t.run(parsed.data, me)), isError: false };
  } catch (e) {
    console.error("divo tool failed", name, e);
    return { content: "The database could not be read for this question.", isError: true };
  }
}
