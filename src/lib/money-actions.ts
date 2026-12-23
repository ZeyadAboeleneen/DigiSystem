"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/smart-form";
import type { Currency, Prisma } from "@/generated/prisma/client";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { fieldError, failed, safeBack, validate, type Values } from "@/lib/form";
import { fmt, parseDay, todayCairo } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import {
  audit,
  confirmClose,
  dec,
  isLocked,
  isSplitMode,
  monthOf,
  monthRange,
  pi,
  reopenClose,
  resolveEgp,
  treasuryBalance,
  walletBalance,
} from "@/lib/money";
import {
  adjustmentSchema,
  expenseSchema,
  fxSchema,
  payoutSchema,
  paymentSchema,
  quickSaleSchema,
  transferSchema,
  treasuryLoanSchema,
  treasuryPctSchema,
  walletSchema,
} from "@/lib/schemas";
import { syncInvoiceStatus } from "@/lib/invoices";
import { createSubscription } from "@/lib/renewals";
import { buildSearchText } from "@/lib/text";

// Money writes (spec §4.6–§4.10, §6). Each one:
//  1. validates with the shared schema,
//  2. refuses future dates and dates inside a closed month (§6.6),
//  3. stores amount, currency, fx_rate and amount_egp (§6.1),
//  4. writes the partner-ledger / treasury rows that keep cash = treasury + owed + free,
//  5. leaves an audit entry.

type Tx = Prisma.TransactionClient;

function refreshMoney() {
  revalidatePath("/");
  revalidatePath("/money", "layout");
}

/** Date checks shared by every money row: not in the future, not in a closed month. */
async function dateGuard(values: Values, field: string, day: string, previousDay?: Date) {
  if (day > todayCairo()) return fieldError(values, field, "future_date");
  if (await isLocked(day)) return fieldError(values, field, "month_locked");
  if (previousDay && (await isLocked(previousDay))) return failed(values, "month_locked");
  return null;
}

/** A row in `rowCurrency` may land in a wallet of the same currency, or in an EGP wallet (as EGP). */
const fitsWallet = (walletCurrency: Currency, rowCurrency: Currency) =>
  walletCurrency === rowCurrency || walletCurrency === "EGP";

/** Where to go after a save: the page the form came from, or the money page of the row's month. */
const backTo = (data: FormData, fallback: string) => {
  const back = data.get("back")?.toString();
  return back && back !== "/money" ? safeBack(back, fallback) : fallback;
};

// ───────── wallets ─────────

export async function saveWallet(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(walletSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  const fields = {
    name: d.name,
    kind: d.kind,
    currency: d.currency,
    holderPartnerId: d.holderPartnerId,
    openingBalance: d.openingBalance,
    openingOn: parseDay(d.openingOn),
    active: d.active === "true",
  };
  let walletId = id;
  try {
    if (id) {
      const before = await db.wallet.findUnique({ where: { id } });
      // The currency is fixed once money has moved through the wallet.
      await db.wallet.update({ where: { id }, data: { ...fields, currency: before?.currency ?? fields.currency } });
      await audit(v.me.id, "update", "wallet", id, before, fields);
    } else {
      walletId = (await db.wallet.create({ data: fields })).id;
      await audit(v.me.id, "create", "wallet", walletId, undefined, fields);
    }
  } catch {
    return failed(v.values);
  }
  refreshMoney();
  redirect(`/money/wallets/${walletId}`);
}

// ───────── payments ─────────

export async function savePayment(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(paymentSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  const before = id ? await db.payment.findUnique({ where: { id } }) : null;
  if (id && !before) return failed(v.values, "not_found");
  const guard = await dateGuard(v.values, "receivedAt", d.receivedAt, before?.receivedAt);
  if (guard) return guard;

  const wallet = await db.wallet.findUnique({ where: { id: d.walletId } });
  if (!wallet) return fieldError(v.values, "walletId", "invalid_choice");
  if (!fitsWallet(wallet.currency, d.currency)) return fieldError(v.values, "currency", "currency_mismatch");
  if (d.engagementId) {
    const e = await db.engagement.findUnique({ where: { id: d.engagementId } });
    if (!e || e.clientId !== d.clientId) return fieldError(v.values, "engagementId", "invalid_choice");
  }
  if (d.invoiceId) {
    const inv = await db.invoice.findUnique({ where: { id: d.invoiceId } });
    if (!inv || inv.clientId !== d.clientId || inv.status === "void") return fieldError(v.values, "invoiceId", "invalid_choice");
  }
  const fx = await resolveEgp(d.amount, d.currency, d.fxRate, d.receivedAt);
  if (!fx.ok) return fieldError(v.values, "fxRate", "fx_needed");

  const fields = {
    clientId: d.clientId,
    engagementId: d.engagementId,
    renewalCycleId: d.renewalCycleId,
    invoiceId: d.invoiceId,
    walletId: d.walletId,
    amount: d.amount,
    currency: d.currency,
    fxRate: fx.fxRate,
    amountEgp: fx.amountEgp,
    receivedAt: parseDay(d.receivedAt),
    methodNote: d.methodNote,
    note: d.note,
  };
  try {
    if (id) {
      await db.payment.update({ where: { id }, data: fields });
      await audit(v.me.id, "update", "payment", id, before, fields);
    } else {
      const row = await db.payment.create({ data: { ...fields, createdBy: v.me.id } });
      await audit(v.me.id, "create", "payment", row.id, undefined, fields);
    }
  } catch {
    return failed(v.values);
  }
  // An invoice is "paid" once its linked payments cover it (spec §4.12).
  await syncInvoiceStatus(d.invoiceId);
  if (before?.invoiceId && before.invoiceId !== d.invoiceId) await syncInvoiceStatus(before.invoiceId);
  refreshMoney();
  revalidatePath(`/clients/${d.clientId}`);
  revalidatePath("/invoices", "layout");
  redirect(backTo(data, `/money?m=${monthOf(d.receivedAt)}`));
}

// ───────── expenses ─────────

/** Re-derive the ledger / treasury rows an expense implies (none once it is deleted). */
async function syncExpense(tx: Tx, expenseId: string, by: string) {
  const e = await tx.expense.findUniqueOrThrow({ where: { id: expenseId } });
  await tx.partnerLedger.deleteMany({ where: { expenseId } });
  await tx.treasuryMove.deleteMany({ where: { expenseId } });
  if (e.deletedAt) return;
  // Paid from a partner's pocket: the company now owes it to them ("ليا").
  if (e.paidByPartnerId) {
    await tx.partnerLedger.create({
      data: { partnerId: e.paidByPartnerId, kind: "paid_personally", amountEgp: e.amountEgp, occurredOn: e.paidAt, expenseId, note: e.payee ?? e.category, createdBy: by },
    });
  }
  // A company purchase charged to the reserve: the treasury pays it, the month's net is untouched.
  if (e.chargedTo === "treasury") {
    await tx.treasuryMove.create({
      data: { kind: "purchase", amountEgp: dec(-pi(e.amountEgp)), occurredOn: e.paidAt, expenseId, note: e.payee ?? e.category, createdBy: by },
    });
  }
}

export async function saveExpense(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(expenseSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  const before = id ? await db.expense.findUnique({ where: { id } }) : null;
  if (id && !before) return failed(v.values, "not_found");
  const guard = await dateGuard(v.values, "paidAt", d.paidAt, before?.paidAt);
  if (guard) return guard;

  const sourceId = d.source.slice(2);
  let paidFromWalletId: string | null = null;
  let paidByPartnerId: string | null = null;
  if (d.source.startsWith("w:")) {
    const wallet = await db.wallet.findUnique({ where: { id: sourceId } });
    if (!wallet) return fieldError(v.values, "source", "invalid_choice");
    if (!fitsWallet(wallet.currency, d.currency)) return fieldError(v.values, "currency", "currency_mismatch");
    paidFromWalletId = wallet.id;
  } else {
    const partner = await db.partner.findUnique({ where: { id: sourceId } });
    if (!partner) return fieldError(v.values, "source", "invalid_choice");
    paidByPartnerId = partner.id;
  }
  const fx = await resolveEgp(d.amount, d.currency, d.fxRate, d.paidAt);
  if (!fx.ok) return fieldError(v.values, "fxRate", "fx_needed");

  const fields = {
    category: d.category,
    payee: d.payee,
    amount: d.amount,
    currency: d.currency,
    fxRate: fx.fxRate,
    amountEgp: fx.amountEgp,
    paidAt: parseDay(d.paidAt),
    paidFromWalletId,
    paidByPartnerId,
    chargedTo: d.chargedTo,
    renewalCycleId: d.renewalCycleId,
    serverId: d.serverId,
    note: d.note,
  };
  try {
    await db.$transaction(async (tx) => {
      const row = id
        ? await tx.expense.update({ where: { id }, data: fields })
        : await tx.expense.create({ data: { ...fields, createdBy: v.me.id } });
      await syncExpense(tx, row.id, v.me.id);
      await tx.auditLog.create({
        data: { partnerId: v.me.id, action: id ? "update" : "create", entityType: "expense", entityId: row.id, before: before ? JSON.parse(JSON.stringify(before)) : undefined, after: JSON.parse(JSON.stringify(fields)) },
      });
    });
  } catch {
    return failed(v.values);
  }
  refreshMoney();
  redirect(backTo(data, `/money?m=${monthOf(d.paidAt)}`));
}

// ───────── transfers ─────────

export async function saveTransfer(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(transferSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  const before = id ? await db.transfer.findUnique({ where: { id } }) : null;
  if (id && !before) return failed(v.values, "not_found");
  const guard = await dateGuard(v.values, "occurredOn", d.occurredOn, before?.occurredOn);
  if (guard) return guard;
  if (d.fromWalletId === d.toWalletId) return fieldError(v.values, "toWalletId", "same_wallet");

  const [from, to] = await Promise.all([
    db.wallet.findUnique({ where: { id: d.fromWalletId } }),
    db.wallet.findUnique({ where: { id: d.toWalletId } }),
  ]);
  if (!from) return fieldError(v.values, "fromWalletId", "invalid_choice");
  if (!to) return fieldError(v.values, "toWalletId", "invalid_choice");
  if (from.currency !== to.currency) return fieldError(v.values, "toWalletId", "currency_mismatch");
  const fx = await resolveEgp(d.amount, from.currency, d.fxRate, d.occurredOn);
  if (!fx.ok) return fieldError(v.values, "fxRate", "fx_needed");

  const fields = {
    fromWalletId: from.id,
    toWalletId: to.id,
    amount: d.amount,
    currency: from.currency,
    fxRate: fx.fxRate,
    amountEgp: fx.amountEgp,
    fee: d.fee,
    occurredOn: parseDay(d.occurredOn),
    note: d.note,
  };
  try {
    if (id) {
      await db.transfer.update({ where: { id }, data: fields });
      await audit(v.me.id, "update", "transfer", id, before, fields);
    } else {
      const row = await db.transfer.create({ data: { ...fields, createdBy: v.me.id } });
      await audit(v.me.id, "create", "transfer", row.id, undefined, fields);
    }
  } catch {
    return failed(v.values);
  }
  refreshMoney();
  redirect(backTo(data, `/money?m=${monthOf(d.occurredOn)}`));
}

// ───────── payouts, deposits and treasury loans ─────────

/**
 * Re-derive what a payout implies.
 *  - payout (out): cash leaves the wallet, the partner's balance drops by the same amount.
 *  - deposit (in): cash enters the wallet, the company owes it to the partner.
 *  - treasury loan (out, linked treasury move): cash leaves, the treasury drops; the partner's
 *    balance is untouched and the loan is deducted from their next shares (spec §6.3).
 */
async function syncPayout(tx: Tx, payoutId: string, by: string) {
  const p = await tx.payout.findUniqueOrThrow({ where: { id: payoutId }, include: { treasuryMove: true } });
  await tx.partnerLedger.deleteMany({ where: { payoutId } });
  const egp = pi(p.amountEgp);
  if (p.treasuryMove) {
    await tx.treasuryMove.update({
      where: { id: p.treasuryMove.id },
      data: { amountEgp: dec(p.deletedAt ? 0 : -egp), occurredOn: p.occurredOn, partnerId: p.partnerId, note: p.note },
    });
    return;
  }
  if (p.deletedAt) return;
  await tx.partnerLedger.create({
    data: {
      partnerId: p.partnerId,
      kind: p.direction === "out" ? "payout" : "deposit",
      amountEgp: dec(p.direction === "out" ? -egp : egp),
      occurredOn: p.occurredOn,
      payoutId,
      note: p.note,
      createdBy: by,
    },
  });
}

async function savePayoutLike(
  kind: "payout" | "loan",
  id: string | null,
  d: { partnerId: string; walletId: string; direction: "out" | "in"; amount: string; fxRate: string | null; occurredOn: string; note: string | null },
  values: Values,
  me: { id: string },
): Promise<FormState | { ok: string }> {
  const before = id ? await db.payout.findUnique({ where: { id } }) : null;
  if (id && !before) return failed(values, "not_found");
  // Partner accounts are private: only your own, whether it is new or being edited (spec §4.10).
  if (d.partnerId !== me.id || (before && before.partnerId !== me.id)) return failed(values, "not_yours");
  const guard = await dateGuard(values, "occurredOn", d.occurredOn, before?.occurredOn);
  if (guard) return guard;
  const [wallet, partner] = await Promise.all([
    db.wallet.findUnique({ where: { id: d.walletId } }),
    db.partner.findUnique({ where: { id: d.partnerId } }),
  ]);
  if (!wallet) return fieldError(values, "walletId", "invalid_choice");
  if (!partner) return fieldError(values, "partnerId", "invalid_choice");

  // A payout may not exceed what the wallet holds (spec §6.6).
  if (d.direction === "out") {
    let available = await walletBalance(wallet);
    if (before && before.walletId === wallet.id && !before.deletedAt) available += pi(before.amount);
    if (pi(d.amount) > available) return fieldError(values, "amount", "over_balance");
  }
  const fx = await resolveEgp(d.amount, wallet.currency, d.fxRate, d.occurredOn);
  if (!fx.ok) return fieldError(values, "fxRate", "fx_needed");
  // A treasury loan may not exceed what the treasury holds.
  if (kind === "loan") {
    let inTreasury = await treasuryBalance();
    if (before && !before.deletedAt) inTreasury += pi(before.amountEgp);
    if (pi(fx.amountEgp) > inTreasury) return fieldError(values, "amount", "over_treasury");
  }

  const fields = {
    partnerId: partner.id,
    walletId: wallet.id,
    direction: d.direction,
    amount: d.amount,
    currency: wallet.currency,
    fxRate: fx.fxRate,
    amountEgp: fx.amountEgp,
    occurredOn: parseDay(d.occurredOn),
    note: d.note,
  };
  try {
    const rowId = await db.$transaction(async (tx) => {
      const row = id
        ? await tx.payout.update({ where: { id }, data: fields })
        : await tx.payout.create({ data: { ...fields, createdBy: me.id } });
      if (!id && kind === "loan") {
        await tx.treasuryMove.create({
          data: { kind: "loan_out", amountEgp: "0", occurredOn: fields.occurredOn, partnerId: partner.id, payoutId: row.id, note: d.note, createdBy: me.id },
        });
      }
      await syncPayout(tx, row.id, me.id);
      await tx.auditLog.create({
        data: { partnerId: me.id, action: id ? "update" : "create", entityType: kind, entityId: row.id, before: before ? JSON.parse(JSON.stringify(before)) : undefined, after: JSON.parse(JSON.stringify(fields)) },
      });
      return row.id;
    });
    return { ok: rowId };
  } catch {
    return failed(values);
  }
}

export async function savePayout(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(payoutSchema, data);
  if (!v.ok) return v.state;
  const r = await savePayoutLike("payout", id, v.data, v.values, v.me);
  if (!("ok" in r)) return r;
  refreshMoney();
  redirect(backTo(data, `/money/partners/${v.data.partnerId}`));
}

export async function saveTreasuryLoan(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(treasuryLoanSchema, data);
  if (!v.ok) return v.state;
  const r = await savePayoutLike("loan", id, { ...v.data, direction: "out" }, v.values, v.me);
  if (!("ok" in r)) return r;
  refreshMoney();
  redirect(backTo(data, "/money/treasury"));
}

// ───────── delete and restore (undo instead of a confirm dialog) ─────────

type Kind = "payment" | "expense" | "transfer" | "payout";

async function rowDate(kind: Kind, id: string, me: string) {
  switch (kind) {
    case "payment":
      return (await db.payment.findUnique({ where: { id } }))?.receivedAt;
    case "expense":
      return (await db.expense.findUnique({ where: { id } }))?.paidAt;
    case "transfer":
      return (await db.transfer.findUnique({ where: { id } }))?.occurredOn;
    case "payout":
      // Someone else's payout is treated as not there.
      return (await db.payout.findFirst({ where: { id, partnerId: me } }))?.occurredOn;
  }
}

async function setDeleted(kind: Kind, id: string, deleted: boolean, by: string) {
  const deletedAt = deleted ? new Date() : null;
  await db.$transaction(async (tx) => {
    if (kind === "payment") await tx.payment.update({ where: { id }, data: { deletedAt } });
    if (kind === "transfer") await tx.transfer.update({ where: { id }, data: { deletedAt } });
    if (kind === "expense") {
      await tx.expense.update({ where: { id }, data: { deletedAt } });
      await syncExpense(tx, id, by);
    }
    if (kind === "payout") {
      await tx.payout.update({ where: { id }, data: { deletedAt } });
      await syncPayout(tx, id, by);
    }
    await tx.auditLog.create({ data: { partnerId: by, action: deleted ? "delete" : "restore", entityType: kind, entityId: id } });
  });
  if (kind === "payment") {
    const p = await db.payment.findUnique({ where: { id }, select: { invoiceId: true } });
    await syncInvoiceStatus(p?.invoiceId);
  }
}

export async function deleteMoneyRow(kind: Kind, id: string, back: string) {
  const me = await requirePartner();
  const day = await rowDate(kind, id, me.id);
  const target = safeBack(back, "/money");
  const sep = target.includes("?") ? "&" : "?";
  if (!day) redirect(target);
  if (await isLocked(day)) redirect(`${target}${sep}error=month_locked`);
  await setDeleted(kind, id, true, me.id);
  refreshMoney();
  redirect(`${target}${sep}deleted=${kind}:${id}`);
}

export async function restoreMoneyRow(kind: Kind, id: string, back: string) {
  const me = await requirePartner();
  const day = await rowDate(kind, id, me.id);
  const target = safeBack(back, "/money");
  if (day && !(await isLocked(day))) await setDeleted(kind, id, false, me.id);
  refreshMoney();
  redirect(target);
}

// ───────── treasury and partner corrections ─────────

export async function saveAdjustment(
  target: "treasury_adjustment" | "treasury_opening" | "partner_adjustment",
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const v = await validate(adjustmentSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  const guard = await dateGuard(v.values, "occurredOn", d.occurredOn);
  if (guard) return guard;
  const amount = dec(d.sign === "minus" ? -pi(d.amount) : pi(d.amount));
  const occurredOn = parseDay(d.occurredOn);
  try {
    if (target === "partner_adjustment") {
      if (d.partnerId !== v.me.id) return failed(v.values, "not_yours");
      const row = await db.partnerLedger.create({
        data: { partnerId: d.partnerId, kind: "adjustment", amountEgp: amount, occurredOn, note: d.note, createdBy: v.me.id },
      });
      await audit(v.me.id, "create", "partner_ledger", row.id, undefined, row);
    } else {
      const row = await db.treasuryMove.create({
        data: { kind: target === "treasury_opening" ? "opening" : "adjustment", amountEgp: amount, occurredOn, note: d.note, createdBy: v.me.id },
      });
      await audit(v.me.id, "create", "treasury_move", row.id, undefined, row);
    }
  } catch {
    return failed(v.values);
  }
  refreshMoney();
  redirect(target === "partner_adjustment" ? `/money/partners/${d.partnerId}` : "/money/treasury");
}

/** Treasury % from a month on (spec §4.8). Stored effective-dated; a month close may still override it. */
export async function saveTreasuryPct(_prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(treasuryPctSchema, data);
  if (!v.ok) return v.state;
  const effectiveFrom = monthRange(v.data.fromMonth).start;
  try {
    const row = await db.treasuryPct.upsert({
      where: { effectiveFrom },
      update: { pct: v.data.pct },
      create: { effectiveFrom, pct: v.data.pct },
    });
    await audit(v.me.id, "set", "treasury_pct", row.id, undefined, row);
  } catch {
    return failed(v.values);
  }
  refreshMoney();
  redirect("/money/treasury?done=pct");
}

export async function saveFxRate(_prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(fxSchema, data);
  if (!v.ok) return v.state;
  const date = parseDay(v.data.date);
  try {
    await db.fxRate.upsert({ where: { date }, update: { usdEgp: v.data.usdEgp }, create: { date, usdEgp: v.data.usdEgp } });
    await audit(v.me.id, "set", "fx_rate", v.data.date, undefined, v.data);
  } catch {
    return failed(v.values);
  }
  refreshMoney();
  redirect("/money/treasury?done=fx");
}

// ───────── month close ─────────

export type CloseFormState = { error?: string };

function closeOptions(data: FormData) {
  const split = data.get("split");
  const pctRaw = data.get("pct")?.toString().trim();
  const pct = pctRaw ? Number(pctRaw) : undefined;
  return {
    split: isSplitMode(split) ? split : undefined,
    pct: pct !== undefined && Number.isFinite(pct) ? pct : undefined,
    coverPartnerId: data.get("coverPartnerId")?.toString() || null,
    allowNegativeTreasury: data.get("allowNegativeTreasury") === "on",
  };
}

export async function closeMonth(m: string, _prev: CloseFormState, data: FormData): Promise<CloseFormState> {
  const me = await requirePartner();
  const result = await confirmClose(m, closeOptions(data), me.id);
  if (!result.ok) {
    const { plan } = result;
    return { error: !plan.gate.ok ? plan.gate.reason : plan.locked ? "month_locked" : "deficit_uncovered" };
  }
  refreshMoney();
  redirect(`/money/close/${m}?done=closed`);
}

export async function reopenMonth(m: string, _prev: CloseFormState, data: FormData): Promise<CloseFormState> {
  const me = await requirePartner();
  const reason = data.get("reason")?.toString().trim() ?? "";
  if (!reason) return { error: "reason_required" };
  const result = await reopenClose(m, reason.slice(0, 500), me.id);
  if (!result.ok) return { error: result.reason === "later" ? "reopen_later" : "not_found" };
  refreshMoney();
  redirect(`/money/close/${m}?done=reopened`);
}

// ───────── quick sale (spec §4.2) ─────────

export async function quickSale(_prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(quickSaleSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  const guard = await dateGuard(v.values, "receivedAt", d.receivedAt);
  if (guard) return guard;
  const wallet = await db.wallet.findUnique({ where: { id: d.walletId } });
  if (!wallet) return fieldError(v.values, "walletId", "invalid_choice");
  const fx = await resolveEgp(d.amount, wallet.currency, null, d.receivedAt);
  if (!fx.ok) return fieldError(v.values, "amount", "fx_needed");
  const day = parseDay(d.receivedAt);

  const t = await getDict();
  let clientId = d.clientId;
  try {
    await db.$transaction(async (tx) => {
      if (!clientId) {
        const name = d.clientName!;
        clientId = (await tx.client.create({ data: { name, firstWorkAt: day, searchText: buildSearchText(name), createdBy: v.me.id } })).id;
      }
      const engagement = await tx.engagement.create({
        data: { clientId, type: d.type, title: d.title, price: d.amount, currency: wallet.currency, status: "delivered", occurredOn: day, deliveredAt: day, createdBy: v.me.id },
      });
      const payment = await tx.payment.create({
        data: { clientId, engagementId: engagement.id, walletId: wallet.id, amount: d.amount, currency: wallet.currency, fxRate: fx.fxRate, amountEgp: fx.amountEgp, receivedAt: day, createdBy: v.me.id },
      });
      if (d.subCycle)
        await createSubscription(tx, {
          name: fmt(t.renewals.sub.name, { title: d.title }),
          clientId,
          engagementId: engagement.id,
          price: d.subPrice!,
          currency: wallet.currency,
          cycle: d.subCycle,
          soldOn: day,
          firstDue: d.subFirstDue ? parseDay(d.subFirstDue) : null,
        });
      await tx.client.updateMany({ where: { id: clientId, firstWorkAt: null }, data: { firstWorkAt: day } });
      await tx.auditLog.create({ data: { partnerId: v.me.id, action: "quick_sale", entityType: "payment", entityId: payment.id, after: JSON.parse(JSON.stringify(d)) } });
    });
  } catch {
    return failed(v.values);
  }
  refreshMoney();
  revalidatePath("/clients");
  revalidatePath("/renewals");
  redirect(`/clients/${clientId}?tab=money&done=sold`);
}
