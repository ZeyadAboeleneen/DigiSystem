import "server-only";
import { completeValues, sourceOf } from "@/lib/contract-values";
import { db } from "@/lib/db";
import { documentPage, business } from "@/lib/documents";
import { formatDate, todayCairo, parseDay, type Lang } from "@/lib/format";
import { pi } from "@/lib/money";
import { escapeHtml } from "@/lib/pdf";

// Contracts from templates (spec §4.12). A template is HTML with blanks written as
// {{key}} or {{key|Label shown in the form}}, with ? after the key ({{key?|Label}}) when it may
// stay empty. Generating a contract asks for every blank,
// pre-filled where the app already knows the answer (client name, today's date…), then
// freezes the filled-in text on the contract.
// Some blanks are worked out instead of asked (contract-values.ts): {{price_left}}, {{price_…_words}}
// and {{period_…}}. {{#if key}}…{{/if}} keeps its text only when that value is there and not zero;
// {{#unless key}}…{{/unless}} is the opposite.

const BLANK = /\{\{\s*([\p{L}\p{N}_]+)\s*(\?)?\s*(?:\|\s*([^}]+?)\s*)?\}\}/gu;

const IF = /\{\{#(if|unless)\s+([\p{L}\p{N}_]+)\s*\}\}((?:(?!\{\{#)[\s\S])*?)\{\{\/\1\}\}/gu;
const present = (v: string | undefined) => !!v && v !== "0";

/** when: the value that must be there for this blank to be printed at all. */
export type TemplateField = { key: string; label: string; optional: boolean; when?: string };

/** Every blank in a template, in order of first appearance. One "?" makes the key optional everywhere. */
export function templateFieldList(body: string): TemplateField[] {
  const inside = [...body.matchAll(IF)].filter((m) => m[1] === "if").map((m) => ({ from: m.index, to: m.index + m[0].length, key: m[2] }));
  const seen = new Map<string, { label?: string; optional: boolean; when?: string }>();
  for (const m of body.matchAll(BLANK)) {
    const [, raw, mark, label] = m;
    const key = sourceOf(raw);
    if (!key) continue;
    const f = seen.get(key);
    const when = inside.find((x) => m.index > x.from && m.index < x.to)?.key;
    seen.set(key, {
      label: f?.label ?? (key === raw ? label : undefined),
      optional: !!mark || !!f?.optional,
      // Printed somewhere unconditionally: always needed.
      when: f && !f.when ? undefined : when,
    });
  }
  const list: TemplateField[] = [...seen].map(([key, f]) => ({ key, label: f.label ?? key.replace(/_/g, " "), optional: f.optional, when: f.when }));
  // A blank that depends on another is asked right after it.
  const follows = (f: TemplateField) => !!f.when && f.when !== f.key && seen.has(f.when);
  return list.filter((f) => !follows(f)).flatMap((f) => [f, ...list.filter((x) => follows(x) && x.when === f.key)]);
}

/** What the partner typed → every value the text needs, or what is wrong with it (t.errors keys, by blank). */
export function contractValues(body: string, typed: Record<string, string>) {
  const fields = templateFieldList(body);
  const { values, errors } = completeValues(Object.fromEntries(fields.map((f) => [f.key, typed[f.key] ?? ""])));
  for (const f of fields) {
    if (typed[f.key] || f.optional) continue;
    if (!f.when || (f.when !== f.key && present(values[f.when]))) errors[f.key] = "required";
  }
  return { values, errors };
}

/** Fill the blanks. Values are escaped: what a partner types can never become markup. */
export function fillTemplate(body: string, values: Record<string, string>) {
  // Innermost first, so one condition can sit inside another.
  let text = body;
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(IF, (_, kind: string, key: string, inner: string) => (present(values[key]) === (kind === "if") ? inner : ""));
  }
  return text.replace(BLANK, (_, key: string) => escapeHtml(values[key] ?? "").replace(/\n/g, "<br>"));
}

/** A template written in Arabic is printed right-to-left. */
export const templateLang = (body: string): Lang => (/[\u0600-\u06FF]/.test(body.replace(/<[^>]+>/g, "")) ? "ar" : "en");

/** What the app can fill in on its own for a client. */
export async function knownValues(clientId: string, engagementId: string | null, meId: string) {
  const [client, engagement, biz, mine] = await Promise.all([
    db.client.findUnique({ where: { id: clientId } }).catch(() => null),
    engagementId
      ? db.engagement
          .findUnique({
            where: { id: engagementId },
            include: {
              payments: { where: { deletedAt: null, renewalCycleId: null }, select: { amount: true, currency: true } },
              renewals: { where: { active: true, renewedBy: "digitiva", clientPrice: { gt: 0 } }, orderBy: { createdAt: "desc" }, take: 1 },
            },
          })
          .catch(() => null)
      : null,
    business(),
    // Who signs for us, as this partner wrote it last time.
    db.contract.findFirst({ where: { createdBy: meId }, orderBy: { createdAt: "desc" }, select: { values: true } }),
  ]);
  const today = todayCairo();
  const last = (mine?.values ?? {}) as Record<string, string>;
  const renewal = engagement?.renewals[0];
  // The amounts in a contract are in pounds; a job in dollars is typed by hand.
  const inPounds = engagement?.currency === "EGP" ? engagement : null;
  const paid = (inPounds?.payments ?? []).filter((p) => p.currency === "EGP").reduce((sum, p) => sum + pi(p.amount), 0);
  return {
    client_name: client?.name ?? "",
    client_company: client?.company ?? "",
    client_phone: client?.phone ?? "",
    client_email: client?.email ?? "",
    date: formatDate(parseDay(today), "ar"),
    weekday: new Intl.DateTimeFormat("ar-EG", { weekday: "long", timeZone: "UTC" }).format(parseDay(today)),
    date_en: formatDate(parseDay(today), "en"),
    business_name: biz.name ?? "",
    business_address: biz.address ?? "",
    business_phone: biz.phone ?? "",
    business_email: biz.email ?? "",
    business_site: biz.site ?? "",
    job_title: engagement?.title ?? "",
    job_price: engagement ? String(Number(engagement.price.toString())) : "",
    job_currency: engagement?.currency ?? "",
    owner_name: last.owner_name ?? "",
    owner_national_id: last.owner_national_id ?? "",
    price_total: inPounds ? String(Number(inPounds.price.toString())) : "",
    price_paid: paid ? String(paid / 100) : "",
    price_renewal: renewal?.clientCurrency === "EGP" ? String(Number(renewal.clientPrice.toString())) : "",
    period: renewal?.cycle ?? "yearly",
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
