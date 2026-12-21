import "server-only";
import { db } from "@/lib/db";
import { documentPage, business } from "@/lib/documents";
import { formatDate, todayCairo, parseDay, type Lang } from "@/lib/format";
import { escapeHtml } from "@/lib/pdf";

// Contracts from templates (spec §4.12). A template is HTML with blanks written as
// {{key}} or {{key|Label shown in the form}}, with ? after the key ({{key?|Label}}) when it may
// stay empty. Generating a contract asks for every blank,
// pre-filled where the app already knows the answer (client name, today's date…), then
// freezes the filled-in text on the contract.

const BLANK = /\{\{\s*([\p{L}\p{N}_]+)\s*(\?)?\s*(?:\|\s*([^}]+?)\s*)?\}\}/gu;

export type TemplateField = { key: string; label: string; optional: boolean };

/** Every blank in a template, in order of first appearance. One "?" makes the key optional everywhere. */
export function templateFieldList(body: string): TemplateField[] {
  const seen = new Map<string, { label?: string; optional: boolean }>();
  for (const [, key, mark, label] of body.matchAll(BLANK)) {
    const f = seen.get(key);
    seen.set(key, { label: f?.label ?? label, optional: !!mark || !!f?.optional });
  }
  return [...seen].map(([key, f]) => ({ key, label: f.label ?? key.replace(/_/g, " "), optional: f.optional }));
}

/** Fill the blanks. Values are escaped: what a partner types can never become markup. */
export function fillTemplate(body: string, values: Record<string, string>) {
  return body.replace(BLANK, (_, key: string) => escapeHtml(values[key] ?? "").replace(/\n/g, "<br>"));
}

/** A template written in Arabic is printed right-to-left. */
export const templateLang = (body: string): Lang => (/[\u0600-\u06FF]/.test(body.replace(/<[^>]+>/g, "")) ? "ar" : "en");

/** What the app can fill in on its own for a client. */
export async function knownValues(clientId: string, engagementId?: string | null) {
  const [client, engagement, biz] = await Promise.all([
    db.client.findUnique({ where: { id: clientId } }).catch(() => null),
    engagementId ? db.engagement.findUnique({ where: { id: engagementId } }).catch(() => null) : null,
    business(),
  ]);
  const today = todayCairo();
  return {
    client_name: client?.name ?? "",
    client_company: client?.company ?? "",
    client_phone: client?.phone ?? "",
    client_email: client?.email ?? "",
    date: formatDate(parseDay(today), "ar"),
    date_en: formatDate(parseDay(today), "en"),
    business_name: biz.name ?? "",
    business_address: biz.address ?? "",
    business_phone: biz.phone ?? "",
    business_email: biz.email ?? "",
    business_site: biz.site ?? "",
    job_title: engagement?.title ?? "",
    job_price: engagement ? String(Number(engagement.price.toString())) : "",
    job_currency: engagement?.currency ?? "",
  } as Record<string, string>;
}

/** The contract as a full printable page. Fills and freezes the body the first time. */
export async function renderContract(contractId: string) {
  const c = await db.contract.findUnique({ where: { id: contractId }, include: { template: true } }).catch(() => null);
  if (!c) return null;
  let body = c.bodyHtml;
  if (!body) {
    if (!c.template) return null;
    body = fillTemplate(c.template.body, (c.values ?? {}) as Record<string, string>);
    await db.contract.update({ where: { id: c.id }, data: { bodyHtml: body } });
  }
  const lang = templateLang(body);
  return documentPage({ lang, title: c.title, biz: await business(), body: `<div class="contract">${body}</div>` });
}
