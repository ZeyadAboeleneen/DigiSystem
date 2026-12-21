"use server";

import { mkdir, writeFile } from "node:fs/promises";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/smart-form";
import { requirePartner } from "@/lib/auth";
import { renderContract, templateFieldList } from "@/lib/contracts";
import { db } from "@/lib/db";
import { fieldError, failed, validate } from "@/lib/form";
import { parseDay, todayCairo } from "@/lib/format";
import { invoicePrefix, nextInvoiceNumber, syncInvoiceStatus } from "@/lib/invoices";
import { audit, dec, pi } from "@/lib/money";
import { chromiumPath, renderPdf } from "@/lib/pdf";
import { contractTemplateSchema, invoiceSchema } from "@/lib/schemas";
import { storagePath, storeUpload } from "@/lib/storage";

// Invoices and contracts (spec §4.12). Nothing is sent automatically: the partner downloads
// the PDF and sends it.

// ───────── invoices ─────────

export async function saveInvoice(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(invoiceSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;

  const client = await db.client.findUnique({ where: { id: d.clientId } });
  if (!client) return fieldError(v.values, "clientId", "invalid_choice");
  if (d.engagementId) {
    const e = await db.engagement.findUnique({ where: { id: d.engagementId } });
    if (!e || e.clientId !== d.clientId) return fieldError(v.values, "engagementId", "invalid_choice");
  }
  if (d.renewalCycleId) {
    const c = await db.renewalCycle.findUnique({ where: { id: d.renewalCycleId }, include: { renewal: true } });
    if (!c || (c.renewal.clientId && c.renewal.clientId !== d.clientId)) return fieldError(v.values, "renewalCycleId", "invalid_choice");
  }

  // Line totals in piasters, so the invoice total is exact.
  const lines = d.lines.map((l) => {
    const unit = pi(l.unitPrice);
    const total = Math.round(Number(l.qty) * unit);
    return { description: l.description, qty: l.qty, unitPrice: dec(unit), total: dec(total), p: total };
  });
  const total = lines.reduce((s, l) => s + l.p, 0);
  if (total <= 0) return fieldError(v.values, "lines", "invalid_lines");

  const fields = {
    clientId: d.clientId,
    engagementId: d.engagementId,
    renewalCycleId: d.renewalCycleId,
    currency: d.currency,
    issuedAt: parseDay(d.issuedAt),
    dueAt: parseDay(d.dueAt),
    note: d.note,
    total: dec(total),
  };
  const lineRows = lines.map(({ p: _p, ...l }) => l);

  let invoiceId = id;
  try {
    if (id) {
      const before = await db.invoice.findUnique({ where: { id }, include: { lines: true, _count: { select: { payments: true } } } });
      if (!before) return failed(v.values, "not_found");
      if (before.status === "void" || before._count.payments > 0) return failed(v.values, "invoice_locked");
      await db.$transaction(async (tx) => {
        await tx.invoiceLine.deleteMany({ where: { invoiceId: id } });
        await tx.invoice.update({ where: { id }, data: { ...fields, lines: { create: lineRows } } });
      });
      await audit(v.me.id, "update", "invoice", id, before, { ...fields, lines: lineRows });
    } else {
      const prefix = await invoicePrefix();
      const year = Number(d.issuedAt.slice(0, 4));
      invoiceId = await db.$transaction(async (tx) => {
        const n = await nextInvoiceNumber(tx, year, prefix);
        const row = await tx.invoice.create({
          data: { ...fields, number: n.number, year: n.year, seq: n.seq, status: "issued", createdBy: v.me.id, lines: { create: lineRows } },
        });
        return row.id;
      });
      await audit(v.me.id, "create", "invoice", invoiceId, undefined, { ...fields, lines: lineRows });
    }
  } catch (e) {
    console.error(e);
    return failed(v.values);
  }
  await syncInvoiceStatus(invoiceId);
  revalidatePath("/invoices", "layout");
  revalidatePath(`/clients/${d.clientId}`);
  redirect(`/invoices/${invoiceId}`);
}

/** Void (or undo a void). An invoice with payments can't be voided: move the payments first. */
export async function setInvoiceVoid(id: string, voided: boolean) {
  const me = await requirePartner();
  const inv = await db.invoice.findUnique({ where: { id }, include: { _count: { select: { payments: true } } } });
  if (!inv) redirect("/invoices");
  if (voided && inv._count.payments > 0) redirect(`/invoices/${id}?error=has_payments`);
  await db.invoice.update({ where: { id }, data: { status: voided ? "void" : "issued" } });
  await audit(me.id, voided ? "void" : "unvoid", "invoice", id, { status: inv.status }, { status: voided ? "void" : "issued" });
  if (!voided) await syncInvoiceStatus(id);
  revalidatePath("/invoices", "layout");
  revalidatePath(`/clients/${inv.clientId}`);
  redirect(`/invoices/${id}${voided ? "?done=voided" : ""}`);
}

// ───────── contract templates ─────────

export async function saveTemplate(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(contractTemplateSchema, data);
  if (!v.ok) return v.state;
  const fields = { name: v.data.name, body: v.data.body, active: v.data.active === "true" };
  let templateId = id;
  try {
    if (id) await db.contractTemplate.update({ where: { id }, data: fields });
    else templateId = (await db.contractTemplate.create({ data: fields })).id;
  } catch {
    return failed(v.values);
  }
  revalidatePath("/settings/templates");
  redirect(`/settings/templates/${templateId}`);
}

// ───────── contracts ─────────

async function writeContractPdf(contractId: string, html: string) {
  if (!chromiumPath()) return null;
  try {
    const bytes = await renderPdf(html);
    const key = `contracts/${contractId}.pdf`;
    const file = storagePath(key);
    await mkdir(file.replace(/[\\/][^\\/]+$/, ""), { recursive: true });
    await writeFile(file, bytes);
    return key;
  } catch (e) {
    console.error("contract pdf failed", e);
    return null;
  }
}

/**
 * Generate a contract for a client from a template. The filled-in text is frozen on the
 * contract, so editing the template later never changes a contract already made.
 */
export async function generateContract(templateId: string, clientId: string, _prev: FormState, data: FormData): Promise<FormState> {
  const me = await requirePartner();
  const values = Object.fromEntries([...data.entries()].map(([k, val]) => [k, String(val)])) as Record<string, string>;
  const [template, client] = await Promise.all([
    db.contractTemplate.findUnique({ where: { id: templateId } }).catch(() => null),
    db.client.findUnique({ where: { id: clientId } }).catch(() => null),
  ]);
  if (!template || !client) return failed(values, "not_found");

  const errors: Record<string, string> = {};
  const filled: Record<string, string> = {};
  for (const f of templateFieldList(template.body)) {
    const value = (values[`f_${f.key}`] ?? "").trim().slice(0, 2000);
    if (!value && !f.optional) errors[`f_${f.key}`] = "required";
    filled[f.key] = value;
  }
  const engagementId = values.engagementId && /^[0-9a-f-]{36}$/i.test(values.engagementId) ? values.engagementId : null;
  if (Object.keys(errors).length) {
    const { getDict } = await import("@/lib/i18n");
    const t = await getDict();
    return { errors: Object.fromEntries(Object.entries(errors).map(([k, e]) => [k, (t.errors as Record<string, string>)[e]])), values };
  }

  let contractId: string;
  try {
    const title = (values.title ?? "").trim().slice(0, 160) || `${template.name} — ${client.name}`;
    const row = await db.contract.create({
      data: {
        clientId,
        engagementId,
        templateId,
        title,
        values: filled,
        bodyHtml: "",
        status: "draft",
        occurredOn: parseDay(todayCairo()),
        createdBy: me.id,
      },
    });
    contractId = row.id;
    const html = await renderContract(row.id);
    const fileUrl = html ? await writeContractPdf(row.id, html) : null;
    await db.contract.update({ where: { id: row.id }, data: { fileUrl } });
    await audit(me.id, "create", "contract", row.id, undefined, { templateId, clientId, values: filled });
  } catch (e) {
    console.error(e);
    return failed(values);
  }
  revalidatePath(`/clients/${clientId}`);
  redirect(`/contracts/${contractId}`);
}

export async function markContractSent(id: string) {
  const me = await requirePartner();
  const c = await db.contract.update({ where: { id }, data: { status: "sent", sentAt: parseDay(todayCairo()) } });
  await audit(me.id, "sent", "contract", id);
  revalidatePath(`/clients/${c.clientId}`);
  redirect(`/contracts/${id}`);
}

/** Upload the signed copy (PDF or photo) and mark the contract signed on the given date. */
export async function uploadSignedContract(id: string, _prev: FormState, data: FormData): Promise<FormState> {
  const me = await requirePartner();
  const values = { signedAt: String(data.get("signedAt") ?? "") };
  const contract = await db.contract.findUnique({ where: { id } });
  if (!contract) return failed(values, "not_found");
  const day = values.signedAt;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fieldError(values, "signedAt", "invalid_date");
  if (day > todayCairo()) return fieldError(values, "signedAt", "future_date");

  const file = data.get("file");
  if (!(file instanceof File) || file.size === 0) return fieldError(values, "file", "file_required");
  const stored = await storeUpload(`contracts/${id}-signed`, file);
  if (!stored.ok) return fieldError(values, "file", stored.reason);

  await db.contract.update({
    where: { id },
    data: { status: "signed", signedAt: parseDay(day), signedFileUrl: stored.key, sentAt: contract.sentAt ?? parseDay(day) },
  });
  await audit(me.id, "signed", "contract", id, { status: contract.status }, { status: "signed", signedAt: day, file: stored.key });
  revalidatePath(`/clients/${contract.clientId}`);
  redirect(`/contracts/${id}?done=signed`);
}

/** Make the PDF again (e.g. the business details changed, or Chromium wasn't there the first time). */
export async function regenerateContractPdf(id: string) {
  await requirePartner();
  const html = await renderContract(id);
  if (html) {
    const fileUrl = await writeContractPdf(id, html);
    if (fileUrl) await db.contract.update({ where: { id }, data: { fileUrl } });
  }
  redirect(`/contracts/${id}`);
}
