// One-time import of past months (spec §12, phase 2) from a JSON file prepared from the 2026 workbook.
// The JSON holds real names and amounts, so it lives in data/ (git-ignored) and is never committed.
//
//   npm run import:history -- data/import-2026.json --by Rawan            check only, writes nothing
//   npm run import:history -- data/import-2026.json --by Rawan --write    import (once; refuses a second time)
//   npm run import:history -- data/import-2026.json --by Rawan --close    then close the finished months, in order
//
// The rows are written exactly as the app's own forms write them (src/lib/money-actions.ts), and months
// are closed by the app's own confirmClose, so nothing here has its own idea of the money rules.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { db } from "../src/lib/db";
import { parseDay, todayCairo } from "../src/lib/format";
import { cashPosition, confirmClose, dec, isLocked, monthFigures, monthOf, num, partnerPositions, pi, treasuryBalance } from "../src/lib/money";
import { EXPENSE_CATEGORIES } from "../src/lib/schemas";
import { buildSearchText } from "../src/lib/text";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.number().positive().refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "more than 2 decimals");
const note = z.string().optional();
const Plan = z.strictObject({
  key: z.string().min(1), // remembered in settings so the same file cannot go in twice
  wallets: z.array(z.strictObject({
    key: z.string(), name: z.string(), kind: z.enum(["instapay", "vodafone_cash", "bank", "cash", "card", "other"]), holder: z.string().nullable(), openingOn: day,
    // What it really held on that day. Older rows are history and do not move it. null = not known yet, so nothing can be written.
    opening: z.number().nonnegative().nullable(),
  })),
  clients: z.array(z.strictObject({ key: z.string(), name: z.string(), notes: note })),
  payments: z.array(z.strictObject({
    client: z.string(), wallet: z.string(), amount, on: day, note,
    // Set only when the payment is the whole price of a finished job; otherwise the price is unknown and no job is invented.
    job: z.strictObject({ type: z.enum(["website", "system", "both", "invitation", "other"]), title: z.string() }).optional(),
  })),
  expenses: z.array(z.strictObject({
    category: z.enum(EXPENSE_CATEGORIES as unknown as [string, ...string[]]), payee: z.string(), amount, on: day,
    wallet: z.string().optional(), partner: z.string().optional(), chargedTo: z.enum(["month", "treasury"]), note,
  }).refine((e) => !!e.wallet !== !!e.partner, "exactly one of wallet or partner")),
  payouts: z.array(z.strictObject({ partner: z.string(), wallet: z.string(), amount, on: day, note })),
  expected: z.record(z.string(), z.strictObject({ revenue: z.number(), expenses: z.number(), treasury: z.number() })), // per month, worked out separately
  // The partners had already settled everything before this day (the 1st of the first month run in the app).
  // How the partners split those months (see SplitMode). "after" may leave the treasury below zero until settle() corrects it.
  split: z.enum(["before", "after"]),
  settledBefore: day.refine((d) => d.endsWith("-01"), "must be the 1st of a month"),
});

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const by = args[args.indexOf("--by") + 1];
const file = args[0];
const die = (m: string): never => {
  throw new Error(m);
};
const money = (piasters: number) => num(piasters).toLocaleString("en", { minimumFractionDigits: 2 });

async function main() {
  if (!file || file.startsWith("--") || !flag("--by") || !by) die("usage: npm run import:history -- <file.json> --by <partner> [--write | --close]");
  const plan = Plan.parse(JSON.parse(readFileSync(file, "utf8")));
  const partners = new Map((await db.partner.findMany()).map((p) => [p.name, p.id]));
  const partner = (name: string) => partners.get(name) ?? die(`no partner called "${name}" (have: ${[...partners.keys()].join(", ")})`);
  const me = partner(by);
  const marker = `import:${plan.key}`;
  const done = await db.setting.findUnique({ where: { key: marker } });
  const months = Object.keys(plan.expected).sort();

  if (flag("--close")) {
    if (!done) die("import the file first (--write)");
    await closeAll(months, me, plan);
    return;
  }

  // ── checks: every one runs before anything is written ──
  if (done) die(`"${plan.key}" is already imported`);
  const today = todayCairo();
  const walletKeys = new Set(plan.wallets.map((w) => w.key));
  const clientKeys = new Set(plan.clients.map((c) => c.key));
  if (walletKeys.size !== plan.wallets.length || clientKeys.size !== plan.clients.length) die("a wallet or client key is repeated");
  const rows = [...plan.payments, ...plan.expenses, ...plan.payouts];
  for (const r of rows) {
    if (r.on > today) die(`future date ${r.on}`);
    if (r.wallet && !walletKeys.has(r.wallet)) die(`unknown wallet ${r.wallet}`);
    if ("partner" in r && r.partner) partner(r.partner);
    if ("client" in r && !clientKeys.has(r.client)) die(`unknown client ${r.client}`);
    if (!months.includes(monthOf(r.on))) die(`no expected totals for ${monthOf(r.on)}`);
  }
  for (const w of plan.wallets) {
    if (w.holder) partner(w.holder);
    if (w.openingOn !== plan.settledBefore) die(`${w.name}: must open on ${plan.settledBefore}, the day the app takes over`);
  }
  for (const m of months) if (await isLocked(`${m}-01`)) die(`${m} is already closed`);
  for (const w of plan.wallets) if (await db.wallet.findFirst({ where: { name: w.name } })) die(`a wallet called "${w.name}" already exists`);
  const already = await db.payment.count({ where: { deletedAt: null, receivedAt: { gte: parseDay(`${months[0]}-01`) } } });
  if (already) console.log(`! ${already} payments are already in the app since ${months[0]}. Check they are not also in this file.`);

  const sum = (rs: { amount: number }[]) => rs.reduce((s, r) => s + pi(r.amount), 0);
  let bad = 0;
  for (const m of months) {
    const rev = sum(plan.payments.filter((r) => monthOf(r.on) === m));
    const exp = sum(plan.expenses.filter((r) => monthOf(r.on) === m && r.chargedTo === "month"));
    const buy = sum(plan.expenses.filter((r) => monthOf(r.on) === m && r.chargedTo === "treasury"));
    const ok = rev === pi(plan.expected[m].revenue) && exp === pi(plan.expected[m].expenses) && buy === pi(plan.expected[m].treasury);
    if (!ok) bad++;
    console.log(`${m}  income ${money(rev).padStart(10)}  expenses ${money(exp).padStart(10)}  from the company's share ${money(buy).padStart(10)}  ${ok ? "ok" : "DOES NOT MATCH expected"}`);
  }
  if (bad) die("totals do not match; nothing written");
  console.log(`${plan.wallets.length} wallets, ${plan.clients.length} clients, ${plan.payments.length} payments, ${plan.expenses.length} expenses, ${plan.payouts.length} partner payouts`);
  const unknown = plan.wallets.filter((w) => w.opening === null).map((w) => w.name);
  if (unknown.length) console.log(`! Still needed: what these held on ${plan.settledBefore}: ${unknown.join(", ")}`);
  if (flag("--write") && unknown.length) die("fill in \"opening\" for every wallet first; nothing written");
  if (!flag("--write")) return console.log("Checked only. Nothing written. Add --write to import.");

  await db.$transaction(
    async (tx) => {
      await tx.setting.create({ data: { key: marker, value: { at: new Date().toISOString(), by } } }); // unique key: a parallel run fails here
      const wallets = new Map<string, string>();
      for (const w of plan.wallets) {
        const row = await tx.wallet.create({ data: { name: w.name, kind: w.kind, holderPartnerId: w.holder ? partner(w.holder) : null, openingOn: parseDay(w.openingOn), openingBalance: dec(pi(w.opening)) } });
        wallets.set(w.key, row.id);
      }
      const clients = new Map<string, string>();
      for (const c of plan.clients) {
        const first = plan.payments.filter((p) => p.client === c.key).map((p) => p.on).sort()[0];
        const row = await tx.client.create({
          data: { name: c.name, notes: c.notes, firstWorkAt: first ? parseDay(first) : null, searchText: buildSearchText(c.name), createdBy: me },
        });
        clients.set(c.key, row.id);
      }
      for (const p of plan.payments) {
        const on = parseDay(p.on);
        const clientId = clients.get(p.client)!;
        const value = dec(pi(p.amount));
        const job = p.job && (await tx.engagement.create({
          data: { clientId, type: p.job.type, title: p.job.title, price: value, status: "delivered", occurredOn: on, deliveredAt: on, createdBy: me },
        }));
        await tx.payment.create({
          data: { clientId, engagementId: job?.id, walletId: wallets.get(p.wallet)!, amount: value, amountEgp: value, receivedAt: on, note: p.note, createdBy: me },
        });
      }
      for (const e of plan.expenses) {
        const on = parseDay(e.on);
        const value = dec(pi(e.amount));
        const paidBy = e.partner ? partner(e.partner) : null;
        const row = await tx.expense.create({
          data: {
            category: e.category, payee: e.payee, amount: value, amountEgp: value, paidAt: on, chargedTo: e.chargedTo, note: e.note, createdBy: me,
            paidFromWalletId: e.wallet ? wallets.get(e.wallet)! : null, paidByPartnerId: paidBy,
          },
        });
        // Same rows as syncExpense in money-actions.ts.
        if (paidBy) await tx.partnerLedger.create({ data: { partnerId: paidBy, kind: "paid_personally", amountEgp: value, occurredOn: on, expenseId: row.id, note: e.payee, createdBy: me } });
        if (e.chargedTo === "treasury") await tx.treasuryMove.create({ data: { kind: "purchase", amountEgp: dec(-pi(e.amount)), occurredOn: on, expenseId: row.id, note: e.payee, createdBy: me } });
      }
      for (const p of plan.payouts) {
        const on = parseDay(p.on);
        const value = dec(pi(p.amount));
        const row = await tx.payout.create({ data: { partnerId: partner(p.partner), walletId: wallets.get(p.wallet)!, direction: "out", amount: value, amountEgp: value, occurredOn: on, note: p.note, createdBy: me } });
        // Same row as syncPayout.
        await tx.partnerLedger.create({ data: { partnerId: partner(p.partner), kind: "payout", amountEgp: dec(-pi(p.amount)), occurredOn: on, payoutId: row.id, note: p.note, createdBy: me } });
      }
      await tx.auditLog.create({
        data: { partnerId: me, action: "import", entityType: "history", entityId: plan.key, after: { payments: plan.payments.length, expenses: plan.expenses.length, payouts: plan.payouts.length } },
      });
    },
    { timeout: 120_000 },
  );

  // Read back through the app's own figures.
  if (!already)
    for (const m of months) {
      const f = await monthFigures(m);
      if (f.revenue !== pi(plan.expected[m].revenue) || f.expenses !== pi(plan.expected[m].expenses) || f.treasuryPurchases !== pi(plan.expected[m].treasury)) console.log(`! ${m} reads back differently: income ${money(f.revenue)}, expenses ${money(f.expenses)}`);
    }
  console.log("Imported.");
  await summary();
}

/** Close every settled month of the file that is still open, oldest first (later months are closed in the app). Stops at the first refusal. */
async function closeAll(months: string[], me: string, plan: z.infer<typeof Plan>) {
  for (const m of months.filter((x) => x < monthOf(plan.settledBefore))) {
    if (await isLocked(`${m}-01`)) {
      console.log(`${m}  already closed`);
      continue;
    }
    const r = await confirmClose(m, { split: plan.split, allowNegativeTreasury: plan.split === "after" }, me);
    if (!r.ok) die(`${m} cannot be closed: ${r.plan.gate.ok ? "its loss needs a partner to cover it, close it in the app" : r.plan.gate.reason}`);
    console.log(`${m}  net ${money(r.plan.net).padStart(10)}  treasury ${money(r.plan.treasuryCut + r.plan.leftover).padStart(9)}  each: ${r.plan.shares.map((s) => `${s.name} ${money(s.share)}`).join(", ")}`);
  }
  await settle(me, plan);
  await summary();
}

/**
 * Everything before settledBefore was already paid out between the partners, so nobody is owed anything and the
 * company's money that day is what the wallets held. The amounts actually taken each month were not recorded:
 * one clearly named adjustment per partner says so, instead of inventing payouts.
 */
async function settle(me: string, plan: z.infer<typeof Plan>) {
  const key = `import:${plan.key}:settled`;
  if (await db.setting.findUnique({ where: { key } })) return console.log("already settled");
  const on = parseDay(plan.settledBefore);
  if (await isLocked(plan.settledBefore)) die(`${plan.settledBefore} is in a closed month`);
  const note = "Settled before the app started";
  const before = { occurredOn: { lt: on } };
  await db.$transaction(async (tx) => {
    await tx.setting.create({ data: { key, value: { at: new Date().toISOString() } } });
    const owed = await tx.partnerLedger.groupBy({ by: ["partnerId"], where: before, _sum: { amountEgp: true } });
    for (const o of owed) {
      const amt = pi(o._sum.amountEgp);
      if (amt) await tx.partnerLedger.create({ data: { partnerId: o.partnerId, kind: "adjustment", amountEgp: dec(-amt), occurredOn: on, note, createdBy: me } });
    }
    const held = plan.wallets.reduce((s, w) => s + pi(w.opening), 0);
    const diff = held - pi((await tx.treasuryMove.aggregate({ where: before, _sum: { amountEgp: true } }))._sum.amountEgp);
    if (diff) await tx.treasuryMove.create({ data: { kind: "adjustment", amountEgp: dec(diff), occurredOn: on, note, createdBy: me } });
    await tx.auditLog.create({ data: { partnerId: me, action: "settle", entityType: "history", entityId: plan.key, after: { held, treasuryAdjustment: diff } } });
    console.log(`Settled up to ${plan.settledBefore}: partners at zero, company money ${money(held)} (treasury adjusted by ${money(diff)})`);
  });
}

async function summary() {
  const [c, t, ps] = [await cashPosition(), await treasuryBalance(), await partnerPositions()];
  console.log("\nWallets");
  for (const w of c.wallets) console.log(`  ${w.name}: ${money(w.balance)}`);
  console.log(`Total cash ${money(c.total)} = treasury ${money(t)} + owed to partners ${money(c.owed)} + free ${money(c.free)}`);
  for (const p of ps) console.log(`  ${p.name}: ${money(p.balance)}`);
}

main()
  .catch((e) => {
    console.error(e instanceof z.ZodError ? z.prettifyError(e) : e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
