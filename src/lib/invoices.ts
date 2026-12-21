import "server-only";
import type { Currency, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { latestFx, paidToward, pi } from "@/lib/money";

// Invoices (spec §4.12): DGV-YYYY-NNNN, the counter restarts each year and is never reused.
// "Paid" means the payments linked to the invoice cover its total. Cash basis still holds:
// an invoice is never revenue; only its payments are.

type Tx = Prisma.TransactionClient;

export async function invoicePrefix() {
  const s = await db.setting.findUnique({ where: { key: "invoice_prefix" } });
  return typeof s?.value === "string" && s.value ? s.value : "DGV";
}

/** Next number for a year, taken inside the transaction that creates the invoice. */
export async function nextInvoiceNumber(tx: Tx, year: number, prefix: string) {
  // Lock the year's rows so two invoices saved at the same moment can't take the same number.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${year})`;
  const last = await tx.invoice.findFirst({ where: { year }, orderBy: { seq: "desc" }, select: { seq: true } });
  const seq = (last?.seq ?? 0) + 1;
  return { year, seq, number: `${prefix}-${year}-${String(seq).padStart(4, "0")}` };
}

/** Paid toward an invoice, in the invoice's currency (piasters/cents). */
export function invoicePaid(
  invoice: { currency: Currency },
  payments: { amount: Prisma.Decimal | number | string; currency: Currency; amountEgp: Prisma.Decimal | number | string }[],
  usdRate: number | null,
) {
  return paidToward(invoice, payments, usdRate);
}

/** Issued ↔ paid follows the linked payments. Draft and void are left alone. */
export async function syncInvoiceStatus(invoiceId: string | null | undefined) {
  if (!invoiceId) return;
  const [inv, fx] = await Promise.all([
    db.invoice.findUnique({
      where: { id: invoiceId },
      include: { payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } } },
    }),
    latestFx(),
  ]);
  if (!inv || inv.status === "draft" || inv.status === "void") return;
  const paid = invoicePaid(inv, inv.payments, fx?.rate ?? null);
  const status = paid >= pi(inv.total) ? "paid" : "issued";
  if (status !== inv.status) await db.invoice.update({ where: { id: inv.id }, data: { status } });
}

export async function overdueGraceDays() {
  const s = await db.setting.findUnique({ where: { key: "overdue_grace_days" } });
  const n = Number(s?.value ?? 14);
  return Number.isFinite(n) && n >= 0 ? n : 14;
}
