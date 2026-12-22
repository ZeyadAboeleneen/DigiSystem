import "server-only";
import type { Currency } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parseDay, toDay, todayCairo } from "@/lib/format";

// The money engine (spec §6). Every amount is computed in integer piasters/cents and
// turned back into a decimal only for display or storage, so sums never drift.
//
// One identity holds at all times (spec v1.2, §6.4):
//     cash in the wallets (EGP) = treasury + Σ partner balances + free
// A partner balance is what the company owes that partner in cash right now.
// Every write below keeps that identity: see the comment on each rule.

type Dec = { toString(): string } | number | null | undefined;

/** Decimal → integer piasters. */
export const pi = (d: Dec) => (d === null || d === undefined ? 0 : Math.round(Number(d.toString()) * 100));
/** Integer piasters → decimal string for Prisma. */
export const dec = (piasters: number) => (piasters / 100).toFixed(2);
/** Integer piasters → number for formatting. */
export const num = (piasters: number) => piasters / 100;

// ───────── months ─────────

/** "YYYY-MM" of a business day. */
export const monthOf = (day: string | Date) => (typeof day === "string" ? day : toDay(day)).slice(0, 7);
export const currentMonth = () => monthOf(todayCairo());
export const isMonthKey = (m: string | undefined): m is string => !!m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

export function addMonths(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return toDay(d).slice(0, 7);
}

/** First day, last day, and first day of the next month, as UTC dates. */
export function monthRange(m: string) {
  const start = parseDay(`${m}-01`);
  const next = parseDay(`${addMonths(m, 1)}-01`);
  const end = new Date(next.getTime() - 86_400_000);
  return { start, end, next };
}

// ───────── FX ─────────

/** Most recent USD→EGP rate on or before a day (spec §6.1), or null when none exists. */
export async function fxOn(day: Date): Promise<number | null> {
  const row = await db.fxRate.findFirst({ where: { date: { lte: day } }, orderBy: { date: "desc" } });
  return row ? Number(row.usdEgp.toString()) : null;
}

export async function latestFx() {
  const row = await db.fxRate.findFirst({ orderBy: { date: "desc" } });
  return row ? { rate: Number(row.usdEgp.toString()), date: row.date } : null;
}

/**
 * Amount in its currency → { fxRate, amountEgp } for storage. A USD row uses the typed rate,
 * or the latest one on or before its date. A typed rate for a date with none is saved.
 */
export async function resolveEgp(amount: string, currency: Currency, typedRate: string | null, day: string) {
  if (currency === "EGP") return { ok: true as const, fxRate: "1", amountEgp: dec(pi(amount)) };
  const date = parseDay(day);
  let rate = typedRate ? Number(typedRate) : await fxOn(date);
  if (!rate || rate <= 0) return { ok: false as const };
  if (typedRate) {
    await db.fxRate.upsert({ where: { date }, update: {}, create: { date, usdEgp: typedRate } });
    rate = Number(typedRate);
  }
  return { ok: true as const, fxRate: String(rate), amountEgp: dec(Math.round(pi(amount) * rate)) };
}

// ───────── locks (spec §6.2 step 8) ─────────

export async function closeOf(m: string) {
  return db.monthClose.findUnique({ where: { month: monthRange(m).start } });
}

/** True when a closed (not reopened) month contains this day. */
export async function isLocked(day: string | Date) {
  const c = await closeOf(monthOf(day));
  return !!c && !c.reopenedAt;
}

// ───────── wallets (spec §6.4) ─────────

/** A row's effect on a wallet in the wallet's currency. EGP wallets take amount_egp of USD rows. */
const inWallet = (walletCurrency: Currency, g: { currency: Currency; _sum: { amount: Dec; amountEgp: Dec } }) =>
  g.currency === walletCurrency ? pi(g._sum.amount) : walletCurrency === "EGP" ? pi(g._sum.amountEgp) : 0;

export async function walletBalance(w: { id: string; currency: Currency; openingBalance: Dec; openingOn: Date }) {
  const live = { deletedAt: null };
  const [pay, exp, tIn, tOut, pOut, pIn] = await Promise.all([
    db.payment.groupBy({ by: ["currency"], where: { ...live, walletId: w.id, receivedAt: { gte: w.openingOn } }, _sum: { amount: true, amountEgp: true } }),
    db.expense.groupBy({ by: ["currency"], where: { ...live, paidFromWalletId: w.id, paidAt: { gte: w.openingOn } }, _sum: { amount: true, amountEgp: true } }),
    db.transfer.aggregate({ where: { ...live, toWalletId: w.id, occurredOn: { gte: w.openingOn } }, _sum: { amount: true } }),
    db.transfer.aggregate({ where: { ...live, fromWalletId: w.id, occurredOn: { gte: w.openingOn } }, _sum: { amount: true, fee: true } }),
    db.payout.groupBy({ by: ["currency"], where: { ...live, walletId: w.id, direction: "out", occurredOn: { gte: w.openingOn } }, _sum: { amount: true, amountEgp: true } }),
    db.payout.groupBy({ by: ["currency"], where: { ...live, walletId: w.id, direction: "in", occurredOn: { gte: w.openingOn } }, _sum: { amount: true, amountEgp: true } }),
  ]);
  const sum = (gs: typeof pay) => gs.reduce((s, g) => s + inWallet(w.currency, g), 0);
  return (
    pi(w.openingBalance) +
    sum(pay) +
    pi(tIn._sum.amount) +
    sum(pIn) -
    pi(tOut._sum.amount) -
    pi(tOut._sum.fee) -
    sum(exp) -
    sum(pOut)
  );
}

export async function walletsWithBalances(includeInactive = false) {
  const wallets = await db.wallet.findMany({
    where: includeInactive ? {} : { active: true },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { holder: { select: { id: true, name: true } } },
  });
  const balances = await Promise.all(wallets.map(walletBalance));
  return wallets.map((w, i) => ({ ...w, balance: balances[i] }));
}

// ───────── treasury and partners ─────────

export async function treasuryBalance() {
  return pi((await db.treasuryMove.aggregate({ _sum: { amountEgp: true } }))._sum.amountEgp);
}

/** Per partner: balance (owed to them), what the treasury lent them, what they lent the company. */
export async function partnerPositions() {
  const [partners, balances, tLoans, cLoans] = await Promise.all([
    db.partner.findMany({ orderBy: { name: "asc" } }),
    db.partnerLedger.groupBy({ by: ["partnerId"], _sum: { amountEgp: true } }),
    // loan_out is negative, loan_repaid positive → outstanding = −Σ
    db.treasuryMove.groupBy({ by: ["partnerId"], where: { kind: { in: ["loan_out", "loan_repaid"] } }, _sum: { amountEgp: true } }),
    // loan_to_company is negative (the partner's money absorbed a loss), repaid positive → outstanding = −Σ
    db.partnerLedger.groupBy({ by: ["partnerId"], where: { kind: { in: ["loan_to_company", "loan_to_company_repaid"] } }, _sum: { amountEgp: true } }),
  ]);
  const get = (rows: { partnerId: string | null; _sum: { amountEgp: Dec } }[], id: string) =>
    pi(rows.find((r) => r.partnerId === id)?._sum.amountEgp);
  return partners.map((p) => ({
    ...p,
    balance: get(balances, p.id),
    owesTreasury: Math.max(0, -get(tLoans, p.id)),
    lentCompany: Math.max(0, -get(cLoans, p.id)),
  }));
}

/** Home's "how much do we have" (spec §6.4). */
export async function cashPosition() {
  const [wallets, treasury, partners, fx] = await Promise.all([
    walletsWithBalances(),
    treasuryBalance(),
    partnerPositions(),
    latestFx(),
  ]);
  const byCurrency = { EGP: 0, USD: 0 };
  for (const w of wallets) byCurrency[w.currency] += w.balance;
  const usdInEgp = byCurrency.USD && fx ? Math.round(byCurrency.USD * fx.rate) : 0;
  const total = byCurrency.EGP + usdInEgp;
  const owed = partners.reduce((s, p) => s + Math.max(0, p.balance), 0);
  return {
    wallets,
    byCurrency,
    fx,
    usdUnpriced: byCurrency.USD !== 0 && !fx,
    total,
    treasury,
    owed,
    free: total - treasury - owed,
    partners,
  };
}

// ───────── a month at a glance (spec §6.2 steps 1–3) ─────────

export async function monthFigures(m: string) {
  const { start, end } = monthRange(m);
  const live = { deletedAt: null };
  const [rev, exp, buy, fees] = await Promise.all([
    db.payment.aggregate({ where: { ...live, receivedAt: { gte: start, lte: end } }, _sum: { amountEgp: true } }),
    db.expense.aggregate({ where: { ...live, chargedTo: "month", paidAt: { gte: start, lte: end } }, _sum: { amountEgp: true } }),
    db.expense.aggregate({ where: { ...live, chargedTo: "treasury", paidAt: { gte: start, lte: end } }, _sum: { amountEgp: true } }),
    db.transfer.findMany({ where: { ...live, occurredOn: { gte: start, lte: end }, fee: { gt: 0 } }, select: { fee: true, fxRate: true } }),
  ]);
  // Transfer fees are a cost of the month too; without this they would leak out of "free".
  const feeEgp = fees.reduce((s, f) => s + Math.round(pi(f.fee) * Number(f.fxRate.toString())), 0);
  const revenue = pi(rev._sum.amountEgp);
  const expenses = pi(exp._sum.amountEgp) + feeEgp;
  return { revenue, expenses, feeEgp, treasuryPurchases: pi(buy._sum.amountEgp), net: revenue - expenses };
}

// ───────── treasury % and weights (spec §6.5) ─────────

export async function treasuryPctOn(day: Date) {
  const row = await db.treasuryPct.findFirst({ where: { effectiveFrom: { lte: day } }, orderBy: { effectiveFrom: "desc" } });
  return row ? Number(row.pct.toString()) : 10;
}

/** Partners active in the month and their weight as of its last day. */
export async function weightsFor(m: string) {
  const { start, end } = monthRange(m);
  const partners = await db.partner.findMany({
    where: { activeFrom: { lte: end }, OR: [{ activeTo: null }, { activeTo: { gte: start } }] },
    include: {
      weights: {
        where: { effectiveFrom: { lte: end }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: end } }] },
        orderBy: { effectiveFrom: "desc" },
        take: 1,
      },
    },
    orderBy: { name: "asc" },
  });
  return partners
    .map((p) => ({ id: p.id, name: p.name, weight: p.weights[0] ? Number(p.weights[0].weight.toString()) : 0 }))
    .filter((p) => p.weight > 0);
}

// ───────── month close (spec §6.2, §6.3) ─────────

/** Outstanding partner loans to the company, oldest first, after earlier repayments. */
async function outstandingCompanyLoans() {
  const rows = await db.partnerLedger.findMany({
    where: { kind: { in: ["loan_to_company", "loan_to_company_repaid"] } },
    orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }],
  });
  const repaid = new Map<string, number>();
  for (const r of rows) if (r.kind === "loan_to_company_repaid") repaid.set(r.partnerId, (repaid.get(r.partnerId) ?? 0) + pi(r.amountEgp));
  // Loans are stored negative; reversals (positive loan rows) cancel loans, so net them per partner first.
  const loans: { partnerId: string; date: Date; left: number }[] = [];
  for (const r of rows) {
    if (r.kind !== "loan_to_company") continue;
    const amt = -pi(r.amountEgp);
    if (amt > 0) loans.push({ partnerId: r.partnerId, date: r.occurredOn, left: amt });
    else {
      // a reversal: cancel the partner's most recent loans
      let cancel = -amt;
      for (let i = loans.length - 1; i >= 0 && cancel > 0; i--) {
        if (loans[i].partnerId !== r.partnerId) continue;
        const c = Math.min(cancel, loans[i].left);
        loans[i].left -= c;
        cancel -= c;
      }
    }
  }
  for (const l of loans) {
    const r = repaid.get(l.partnerId) ?? 0;
    const used = Math.min(r, l.left);
    l.left -= used;
    repaid.set(l.partnerId, r - used);
  }
  return loans.filter((l) => l.left > 0);
}

/**
 * When the month's expenses are taken off (spec v1.3, §6.2), chosen at each close:
 *  before: off the revenue first; the treasury % and the partners' shares are cut from what is left.
 *  after:  the whole revenue is split first; the expenses then come out of the company's share.
 */
export type SplitMode = "before" | "after";
export const isSplitMode = (v: unknown): v is SplitMode => v === "before" || v === "after";

/** Starts from what this month used last time, else what the latest closed month used, else "before". */
async function defaultSplit(existing: { snapshot: unknown } | null): Promise<SplitMode> {
  const from = existing ?? (await db.monthClose.findFirst({ where: { reopenedAt: null }, orderBy: { month: "desc" }, select: { snapshot: true } }));
  const split = (from?.snapshot as { split?: unknown } | null)?.split;
  return isSplitMode(split) ? split : "before";
}

export type CloseOptions = {
  /** Take expenses off before or after the split. */
  split?: SplitMode;
  /** Treasury % override for this month (0–100). */
  pct?: number;
  /** Who lends the part of a deficit the treasury cannot cover. */
  coverPartnerId?: string | null;
  /** Let the treasury go below zero instead of asking a partner (needs explicit approval). */
  allowNegativeTreasury?: boolean;
};

export type ClosePlan = Awaited<ReturnType<typeof planClose>>;

/** Everything the close screen shows and the confirm action writes. Pure read. */
export async function planClose(m: string, opts: CloseOptions = {}) {
  const { start, end } = monthRange(m);
  const today = todayCairo();
  const [figures, existing, weights, defaultPct, treasury, loans, tLoans, gate] = await Promise.all([
    monthFigures(m),
    closeOf(m),
    weightsFor(m),
    treasuryPctOn(end),
    treasuryBalance(),
    outstandingCompanyLoans(),
    db.treasuryMove.groupBy({ by: ["partnerId"], where: { kind: { in: ["loan_out", "loan_repaid"] } }, _sum: { amountEgp: true } }),
    closeGate(m),
  ]);

  const pct = opts.pct !== undefined && opts.pct >= 0 && opts.pct <= 100 ? opts.pct : defaultPct;
  const split = opts.split ?? (await defaultSplit(existing));
  // What the treasury % and the shares are cut from.
  let net = split === "after" ? figures.revenue : figures.net;

  // Step 4: repay partners' loans to the company first, oldest first. Returns what is left.
  const repayments: { partnerId: string; amount: number }[] = [];
  const repayFrom = (available: number) => {
    for (const l of loans) {
      if (available <= 0) break;
      const amt = Math.min(available, l.left);
      const row = repayments.find((r) => r.partnerId === l.partnerId);
      if (row) row.amount += amt;
      else repayments.push({ partnerId: l.partnerId, amount: amt });
      available -= amt;
    }
    return available;
  };
  if (split === "before") net = repayFrom(net);

  let treasuryCut = 0;
  let distributable = 0;
  let leftover = 0;
  const shares: { partnerId: string; name: string; weight: number; share: number; deduction: number }[] = [];
  let deficit = 0;
  let treasuryCover = 0;
  let partnerCover = 0;

  if (net >= 0) {
    // Step 5: treasury cut, then the partners by weight, floored; leftover piasters to the treasury.
    treasuryCut = Math.round((net * pct) / 100);
    distributable = net - treasuryCut;
    const totalWeight = weights.reduce((s, w) => s + w.weight, 0);
    let given = 0;
    for (const w of weights) {
      const share = totalWeight ? Math.floor((distributable * w.weight) / totalWeight) : 0;
      given += share;
      // Treasury loans are deducted automatically from the share (spec §6.3).
      const owes = Math.max(0, -pi(tLoans.find((t) => t.partnerId === w.id)?._sum.amountEgp));
      shares.push({ partnerId: w.id, name: w.name, weight: w.weight, share, deduction: Math.min(share, owes) });
    }
    leftover = distributable - given;
  }
  // The company's share of the month, and the part of the expenses it pays itself ("after" only).
  const companyShare = treasuryCut + leftover;
  const expensesFromShare = split === "after" ? Math.min(figures.expenses, companyShare) : 0;
  // What the month adds to the treasury once its own costs (and loans it owes) are out.
  const treasuryGain = split === "after" ? repayFrom(companyShare - expensesFromShare) : companyShare;

  // Step 6 / §6.3: the treasury covers what is short up to its balance; a partner lends the rest.
  // "before": the month lost money. "after": the expenses are more than the company's share.
  deficit = split === "after" ? figures.expenses - expensesFromShare : Math.max(0, -net);
  if (deficit > 0) {
    treasuryCover = opts.allowNegativeTreasury ? deficit : Math.min(deficit, Math.max(0, treasury));
    partnerCover = deficit - treasuryCover;
  }

  // Step 7: what is about to be paid in the next 30 days, so partners can choose to take less.
  const horizon = new Date(parseDay(today).getTime() + 30 * 86_400_000);
  const [cycles, servers] = await Promise.all([
    db.renewalCycle.findMany({
      where: {
        dueAt: { gte: parseDay(today), lte: horizon },
        status: { in: ["upcoming", "due"] },
        renewal: { active: true, renewedBy: "digitiva" },
      },
      include: { renewal: { select: { name: true, costAmount: true, costCurrency: true } } },
      orderBy: { dueAt: "asc" },
    }),
    db.server.findMany({ select: { name: true, monthlyCost: true, costCurrency: true } }),
  ]);
  const upcoming = { EGP: 0, USD: 0 };
  for (const c of cycles) upcoming[c.renewal.costCurrency] += pi(c.renewal.costAmount);
  for (const s of servers) upcoming[s.costCurrency] += pi(s.monthlyCost);

  const needsCover = partnerCover > 0 && !opts.coverPartnerId;
  const locked = !!existing && !existing.reopenedAt;
  // A closed month shows what the close wrote, not today's balances.
  const saved = locked ? (existing.snapshot as Partial<SavedClose> | null) : null;
  return {
    month: m,
    start,
    end,
    ...figures,
    pct,
    defaultPct,
    repayments,
    netAfterRepay: net,
    split,
    companyShare,
    expensesFromShare,
    treasuryGain,
    treasuryCut,
    distributable,
    leftover,
    shares,
    deficit,
    treasury,
    treasuryCover,
    partnerCover,
    coverPartnerId: opts.coverPartnerId ?? null,
    upcoming,
    upcomingCycles: cycles,
    existing,
    locked,
    gate,
    canConfirm: gate.ok && !locked && !needsCover,
    ...(saved && {
      ...pick(saved, ["revenue", "expenses", "feeEgp", "treasuryPurchases", "net", "repayments", "pct", "treasuryCut", "leftover", "distributable", "split", "companyShare", "expensesFromShare", "treasuryGain", "shares", "deficit", "treasuryCover", "partnerCover", "coverPartnerId"]),
      // Closes made before the choice existed took expenses off first.
      ...(saved.split === undefined && {
        split: "before" as const,
        companyShare: (saved.treasuryCut ?? 0) + (saved.leftover ?? 0),
        expensesFromShare: 0,
        treasuryGain: (saved.treasuryCut ?? 0) + (saved.leftover ?? 0),
      }),
      ...(saved.treasuryBefore !== undefined && { treasury: saved.treasuryBefore }),
    }),
  };
}

/** The figures a close keeps in its snapshot. */
type SavedClose = {
  revenue: number;
  expenses: number;
  feeEgp: number;
  treasuryPurchases: number;
  net: number;
  repayments: { partnerId: string; amount: number }[];
  pct: number;
  treasuryCut: number;
  leftover: number;
  distributable: number;
  split: SplitMode;
  companyShare: number;
  expensesFromShare: number;
  treasuryGain: number;
  shares: { partnerId: string; name: string; weight: number; share: number; deduction: number }[];
  deficit: number;
  treasuryBefore: number;
  treasuryCover: number;
  partnerCover: number;
  coverPartnerId: string | null;
};

function pick<T extends object, K extends keyof T>(o: T, keys: K[]): Partial<Pick<T, K>> {
  const out: Partial<Pick<T, K>> = {};
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
}

/** Whether month M may be closed now: it has ended, and no earlier month with activity is open. */
export async function closeGate(m: string): Promise<{ ok: true } | { ok: false; reason: "too_early" | "order"; month?: string }> {
  const { start, end } = monthRange(m);
  if (toDay(end) > todayCairo()) return { ok: false, reason: "too_early" };
  const closed = new Set(
    (await db.monthClose.findMany({ where: { reopenedAt: null }, select: { month: true } })).map((c) => monthOf(c.month)),
  );
  const [p, e] = await Promise.all([
    db.payment.findMany({ where: { deletedAt: null, receivedAt: { lt: start } }, select: { receivedAt: true }, distinct: ["receivedAt"] }),
    db.expense.findMany({ where: { deletedAt: null, paidAt: { lt: start } }, select: { paidAt: true }, distinct: ["paidAt"] }),
  ]);
  const open = [...p.map((r) => monthOf(r.receivedAt)), ...e.map((r) => monthOf(r.paidAt))].filter((x) => !closed.has(x)).sort();
  if (open.length) return { ok: false, reason: "order", month: open[0] };
  return { ok: true };
}

/** Writes the close (spec §6.2 step 8). Re-plans on the server; never trusts numbers from the page. */
export async function confirmClose(m: string, opts: CloseOptions, partnerId: string) {
  const plan = await planClose(m, opts);
  if (!plan.canConfirm) return { ok: false as const, plan };
  const day = plan.end;
  const note = `Close ${m}`;

  await db.$transaction(async (tx) => {
    const data = {
      revenueEgp: dec(plan.revenue),
      expensesEgp: dec(plan.expenses),
      netEgp: dec(plan.net),
      treasuryPct: plan.pct.toFixed(2),
      treasuryCutEgp: dec(plan.treasuryGain),
      deficitEgp: dec(plan.deficit),
      distributableEgp: dec(plan.distributable),
      closedBy: partnerId,
      closedAt: new Date(),
      reopenedAt: null,
      reopenReason: null,
    };
    const snapshot = {
      revenue: plan.revenue,
      expenses: plan.expenses,
      feeEgp: plan.feeEgp,
      treasuryPurchases: plan.treasuryPurchases,
      net: plan.net,
      repayments: plan.repayments,
      pct: plan.pct,
      treasuryCut: plan.treasuryCut,
      leftover: plan.leftover,
      distributable: plan.distributable,
      split: plan.split,
      companyShare: plan.companyShare,
      expensesFromShare: plan.expensesFromShare,
      treasuryGain: plan.treasuryGain,
      shares: plan.shares,
      deficit: plan.deficit,
      treasuryBefore: plan.treasury,
      treasuryCover: plan.treasuryCover,
      partnerCover: plan.partnerCover,
      coverPartnerId: plan.coverPartnerId,
      upcoming: plan.upcoming,
    };
    const close = plan.existing
      ? await tx.monthClose.update({
          where: { id: plan.existing.id },
          data: {
            ...data,
            // Keep the earlier closes of this month (each reopened with a reason) inside the snapshot.
            snapshot: JSON.parse(
              JSON.stringify({
                ...snapshot,
                history: [
                  ...((plan.existing.snapshot as { history?: unknown[] })?.history ?? []),
                  { closedAt: plan.existing.closedAt, reopenedAt: plan.existing.reopenedAt, reason: plan.existing.reopenReason },
                ],
              }),
            ),
          },
        })
      : await tx.monthClose.create({ data: { ...data, month: plan.start, snapshot } });

    const ledger = (pid: string, kind: "share" | "loan_to_company" | "loan_to_company_repaid" | "treasury_loan_deducted", amount: number) =>
      amount !== 0 &&
      tx.partnerLedger.create({
        data: { partnerId: pid, kind, amountEgp: dec(amount), occurredOn: day, monthCloseId: close.id, note, createdBy: partnerId },
      });
    const move = (kind: "cut" | "expenses" | "deficit_cover" | "loan_repaid", amount: number, pid?: string) =>
      amount !== 0 &&
      tx.treasuryMove.create({
        data: { kind, amountEgp: dec(amount), occurredOn: day, partnerId: pid, monthCloseId: close.id, note, createdBy: partnerId },
      });

    // Repaid loans return to the lender's balance (owed to them again).
    for (const r of plan.repayments) await ledger(r.partnerId, "loan_to_company_repaid", r.amount);
    // The company's share comes in, then the month's expenses go out of it: the two rows add up to treasuryGain.
    // (Loans repaid out of the share are already taken off the "cut" row.)
    await move("cut", plan.treasuryGain + plan.expensesFromShare);
    await move("expenses", -plan.expensesFromShare);
    if (plan.split === "after" || plan.deficit === 0) {
      for (const s of plan.shares) {
        await ledger(s.partnerId, "share", s.share);
        // The deduction moves part of the share back to the treasury: the loan shrinks by the same amount.
        await ledger(s.partnerId, "treasury_loan_deducted", -s.deduction);
        await move("loan_repaid", s.deduction, s.partnerId);
      }
    }
    if (plan.deficit > 0) {
      await move("deficit_cover", -plan.treasuryCover);
      // The lender's money absorbs the rest of the loss now and is repaid first at the next profit.
      if (plan.partnerCover > 0 && plan.coverPartnerId) await ledger(plan.coverPartnerId, "loan_to_company", -plan.partnerCover);
    }

    await tx.auditLog.create({
      data: { partnerId, action: "close", entityType: "month_close", entityId: close.id, after: snapshot },
    });
  });
  return { ok: true as const, plan };
}

/** Reopen (spec §6.2 step 9): reverse that close's rows with new rows, then unlock the month. */
export async function reopenClose(m: string, reason: string, partnerId: string) {
  const close = await closeOf(m);
  if (!close || close.reopenedAt) return { ok: false as const, reason: "not_found" as const };
  const later = await db.monthClose.findFirst({ where: { month: { gt: close.month }, reopenedAt: null } });
  if (later) return { ok: false as const, reason: "later" as const, month: monthOf(later.month) };

  await db.$transaction(async (tx) => {
    const note = `Reopen ${m}: ${reason}`;
    const ledger = await tx.partnerLedger.groupBy({ by: ["partnerId", "kind"], where: { monthCloseId: close.id }, _sum: { amountEgp: true } });
    for (const g of ledger) {
      const amt = pi(g._sum.amountEgp);
      if (amt) {
        await tx.partnerLedger.create({
          data: { partnerId: g.partnerId, kind: g.kind, amountEgp: dec(-amt), occurredOn: monthRange(m).end, monthCloseId: close.id, note, createdBy: partnerId },
        });
      }
    }
    const moves = await tx.treasuryMove.groupBy({ by: ["partnerId", "kind"], where: { monthCloseId: close.id }, _sum: { amountEgp: true } });
    for (const g of moves) {
      const amt = pi(g._sum.amountEgp);
      if (amt) {
        await tx.treasuryMove.create({
          data: { kind: g.kind, partnerId: g.partnerId, amountEgp: dec(-amt), occurredOn: monthRange(m).end, monthCloseId: close.id, note, createdBy: partnerId },
        });
      }
    }
    await tx.monthClose.update({ where: { id: close.id }, data: { reopenedAt: new Date(), reopenReason: reason } });
    await tx.auditLog.create({ data: { partnerId, action: "reopen", entityType: "month_close", entityId: close.id, after: { reason } } });
  });
  return { ok: true as const };
}

// ───────── balances owed by clients (spec §4.2) ─────────

/** Paid toward an engagement, in the engagement's currency. */
export function paidToward(
  engagement: { currency: Currency },
  payments: { amount: Dec; currency: Currency; amountEgp: Dec }[],
  usdRate: number | null,
) {
  let paid = 0;
  for (const p of payments) {
    if (p.currency === engagement.currency) paid += pi(p.amount);
    else if (engagement.currency === "EGP") paid += pi(p.amountEgp);
    else if (usdRate) paid += Math.round(pi(p.amountEgp) / usdRate);
  }
  return paid;
}

/** Outstanding per currency for a client's live engagements (in progress or delivered). */
export async function clientOutstanding(clientIds?: string[]) {
  const [engagements, fx] = await Promise.all([
    db.engagement.findMany({
      where: { status: { in: ["in_progress", "delivered"] }, ...(clientIds ? { clientId: { in: clientIds } } : {}) },
      include: { payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } } },
    }),
    latestFx(),
  ]);
  const out = new Map<string, { EGP: number; USD: number }>();
  for (const e of engagements) {
    const left = pi(e.price) - paidToward(e, e.payments, fx?.rate ?? null);
    if (left <= 0) continue;
    const row = out.get(e.clientId) ?? { EGP: 0, USD: 0 };
    row[e.currency] += left;
    out.set(e.clientId, row);
  }
  return out;
}

// ───────── audit ─────────

export async function audit(partnerId: string, action: string, entityType: string, entityId: string, before?: unknown, after?: unknown) {
  const clean = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  await db.auditLog.create({ data: { partnerId, action, entityType, entityId, before: clean(before), after: clean(after) } });
}
