import "server-only";
import type { FieldDef, FormLabels } from "@/components/smart-form";
import type { Dict } from "@/i18n/en";
import { todayCairo, toDay } from "@/lib/format";
import {
  ASSET_KINDS,
  ASSET_STATUS,
  CLIENT_STATUS,
  CURRENCIES,
  CYCLES,
  ENGAGEMENT_SIZES,
  ENGAGEMENT_TYPES,
  JOB_STATUS,
  OFFER_OPEN,
  RENEWED_BY,
  WALLET_KINDS,
} from "@/lib/schemas";

// Field lists per entity, in the current language. Defaults come from the record being
// edited, or smart defaults for a new one (today's date, EGP, the most common choice).

type Opt = { value: string; label: string };
type Rec = Record<string, unknown>;

const opts = (values: readonly string[], labels: Record<string, string>): Opt[] =>
  values.map((v) => ({ value: v, label: labels[v] ?? v }));

const str = (v: unknown) => (v === null || v === undefined ? "" : v instanceof Date ? toDay(v) : String(v));

export function formLabels(t: Dict): FormLabels {
  return { optional: t.app.optional, changed: t.app.changed, cancel: t.app.cancel, saving: t.app.saving, errors: t.errors };
}

export function clientFields(t: Dict, rec?: Rec): FieldDef[] {
  const f = t.clients.fields;
  const fields: FieldDef[] = [
    { name: "name", label: f.name, type: "text", defaultValue: str(rec?.name) },
    { name: "company", label: f.company, type: "text", optional: true, defaultValue: str(rec?.company) },
    { name: "phone", label: f.phone, type: "tel", optional: true, ltr: true, placeholder: "01012345678", half: true, defaultValue: str(rec?.phone) },
    { name: "email", label: f.email, type: "email", optional: true, ltr: true, placeholder: "name@gmail.com", half: true, defaultValue: str(rec?.email) },
    { name: "firstWorkAt", label: f.firstWorkAt, type: "date", optional: true, defaultValue: str(rec?.firstWorkAt) },
  ];
  if (rec) {
    fields.push({ name: "status", label: f.status, type: "select", options: opts(CLIENT_STATUS, t.enums.clientStatus), defaultValue: str(rec.status) });
  }
  fields.push({ name: "notes", label: f.notes, type: "textarea", optional: true, defaultValue: str(rec?.notes) });
  return fields;
}

/** "Is there a subscription?" plus its price, and for a sale the day it is first paid. In the sale's own currency. */
function subscriptionFields(t: Dict, x: { rec?: Rec; firstDue?: boolean }): FieldDef[] {
  const f = t.renewals.sub;
  const on = { field: "subCycle", not: "" };
  return [
    { name: "subCycle", label: f.ask, type: "select", options: [{ value: "", label: f.none }, ...opts(CYCLES, f.every)], hint: f.hint, defaultValue: str(x.rec?.subCycle) },
    { name: "subPrice", label: f.price, type: "money", placeholder: "500", showWhen: on, defaultValue: str(x.rec?.subPrice) },
    ...(x.firstDue ? [{ name: "subFirstDue", label: f.firstDue, type: "date", optional: true, hint: f.firstDueHint, showWhen: on } satisfies FieldDef] : []),
  ];
}

export function engagementFields(t: Dict, rec?: Rec): FieldDef[] {
  const f = t.engagements.fields;
  return [
    { name: "type", label: f.type, type: "select", options: opts(ENGAGEMENT_TYPES, t.enums.engagementType), half: true, defaultValue: str(rec?.type ?? "website") },
    { name: "size", label: f.size, type: "select", optional: true, options: opts(ENGAGEMENT_SIZES, t.enums.engagementSize), half: true, defaultValue: str(rec?.size) },
    { name: "title", label: f.title, type: "text", hint: f.titleHint, defaultValue: str(rec?.title) },
    { name: "price", label: f.price, type: "money", placeholder: "1500", half: true, defaultValue: str(rec?.price) },
    { name: "currency", label: f.currency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, defaultValue: str(rec?.currency ?? "EGP") },
    { name: "status", label: f.status, type: "select", options: opts(JOB_STATUS, t.enums.engagementStatus), half: true, defaultValue: str(rec?.status ?? "in_progress") },
    { name: "occurredOn", label: f.occurredOn, type: "date", half: true, defaultValue: str(rec?.occurredOn ?? todayCairo()) },
    // A saved job's subscriptions are renewals of their own, listed above its form.
    ...(rec ? [] : subscriptionFields(t, { firstDue: true })),
    { name: "deliveredAt", label: f.deliveredAt, type: "date", optional: true, half: true, defaultValue: str(rec?.deliveredAt) },
    { name: "scopeNotes", label: f.scopeNotes, type: "textarea", optional: true, hint: f.scopeHint, defaultValue: str(rec?.scopeNotes) },
  ];
}

/** A possible client's offer. A new one also picks the client, or types a new name. */
export function offerFields(t: Dict, x: { rec?: Rec; clients?: Opt[]; clientId?: string }): FieldDef[] {
  const f = t.engagements.fields;
  const o = t.offers.fields;
  const rec = x.rec;
  return [
    ...(x.clients
      ? ([
          { name: "clientId", label: t.money.quick.fields.client, type: "select", optional: true, options: x.clients, defaultValue: x.clientId ?? "" },
          { name: "clientName", label: t.money.quick.fields.clientName, type: "text", optional: true, half: true, showWhen: { field: "clientId", is: "" } },
          { name: "clientPhone", label: t.clients.fields.phone, type: "tel", optional: true, ltr: true, half: true, placeholder: "01012345678", showWhen: { field: "clientId", is: "" } },
        ] satisfies FieldDef[])
      : []),
    { name: "title", label: o.title, type: "text", hint: f.titleHint, defaultValue: str(rec?.title) },
    { name: "type", label: f.type, type: "select", options: opts(ENGAGEMENT_TYPES, t.enums.engagementType), half: true, defaultValue: str(rec?.type ?? "website") },
    { name: "size", label: f.size, type: "select", optional: true, options: opts(ENGAGEMENT_SIZES, t.enums.engagementSize), half: true, defaultValue: str(rec?.size) },
    { name: "price", label: o.price, type: "money", optional: true, placeholder: "1500", half: true, defaultValue: Number(str(rec?.price)) > 0 ? str(rec?.price) : "" },
    { name: "currency", label: f.currency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, defaultValue: str(rec?.currency ?? "EGP") },
    ...subscriptionFields(t, { rec }),
    { name: "status", label: o.step, type: "select", options: opts(OFFER_OPEN, t.enums.engagementStatus), half: true, defaultValue: str(rec?.status ?? "lead") },
    { name: "followUpAt", label: o.followUpAt, type: "date", optional: true, half: true, defaultValue: str(rec?.followUpAt) },
    { name: "scopeNotes", label: f.scopeNotes, type: "textarea", optional: true, hint: f.scopeHint, defaultValue: str(rec?.scopeNotes) },
  ];
}

export function assetFields(t: Dict, engagements: Opt[], servers: Opt[], rec?: Rec): FieldDef[] {
  const f = t.assets.fields;
  return [
    { name: "kind", label: f.kind, type: "select", options: opts(ASSET_KINDS, t.enums.assetKind), half: true, defaultValue: str(rec?.kind ?? "website") },
    { name: "status", label: f.status, type: "select", options: opts(ASSET_STATUS, t.enums.assetStatus), half: true, defaultValue: str(rec?.status ?? "active") },
    { name: "name", label: f.name, type: "text", defaultValue: str(rec?.name) },
    { name: "url", label: f.url, type: "url", optional: true, ltr: true, placeholder: "https://example.com", defaultValue: str(rec?.url) },
    { name: "engagementId", label: f.engagement, type: "select", optional: true, options: engagements, defaultValue: str(rec?.engagementId) },
    { name: "serverId", label: f.server, type: "select", optional: true, options: servers, half: true, defaultValue: str(rec?.serverId) },
    { name: "provider", label: f.provider, type: "text", optional: true, half: true, defaultValue: str(rec?.provider) },
    { name: "occurredOn", label: f.occurredOn, type: "date", defaultValue: str(rec?.occurredOn ?? todayCairo()) },
    { name: "notes", label: f.notes, type: "textarea", optional: true, defaultValue: str(rec?.notes) },
  ];
}

export function serverFields(t: Dict, rec?: Rec): FieldDef[] {
  const f = t.servers.fields;
  return [
    { name: "name", label: f.name, type: "text", defaultValue: str(rec?.name) },
    { name: "provider", label: f.provider, type: "text", optional: true, placeholder: "Contabo", half: true, defaultValue: str(rec?.provider) },
    { name: "region", label: f.region, type: "text", optional: true, half: true, defaultValue: str(rec?.region) },
    { name: "ip", label: f.ip, type: "text", optional: true, ltr: true, placeholder: "203.0.113.10", defaultValue: str(rec?.ip) },
    { name: "monthlyCost", label: f.monthlyCost, type: "money", placeholder: "350", half: true, defaultValue: str(rec?.monthlyCost ?? "") },
    { name: "costCurrency", label: f.costCurrency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, defaultValue: str(rec?.costCurrency ?? "EGP") },
    { name: "notes", label: f.notes, type: "textarea", optional: true, defaultValue: str(rec?.notes) },
  ];
}

export function renewalFields(
  t: Dict,
  choices: { clients: Opt[]; jobs: Opt[]; assets: Opt[]; servers: Opt[] },
  rec?: Rec,
): FieldDef[] {
  const f = t.renewals.fields;
  const paid = { field: "renewedBy", is: "digitiva" };
  return [
    { name: "name", label: f.name, type: "text", hint: f.nameHint, defaultValue: str(rec?.name) },
    { name: "renewedBy", label: f.renewedBy, type: "select", options: opts(RENEWED_BY, t.enums.renewedBy), defaultValue: str(rec?.renewedBy ?? "digitiva") },
    { name: "clientId", label: f.client, type: "select", optional: true, options: choices.clients, half: true, defaultValue: str(rec?.clientId) },
    { name: "assetId", label: f.asset, type: "select", optional: true, options: choices.assets, half: true, defaultValue: str(rec?.assetId) },
    { name: "engagementId", label: f.engagement, type: "select", optional: true, options: choices.jobs, defaultValue: str(rec?.engagementId) },
    { name: "costAmount", label: f.costAmount, type: "money", placeholder: "20", half: true, showWhen: paid, defaultValue: str(rec?.costAmount ?? "") },
    { name: "costCurrency", label: f.costCurrency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, showWhen: paid, defaultValue: str(rec?.costCurrency ?? "USD") },
    { name: "clientPrice", label: f.clientPrice, type: "money", placeholder: "50", half: true, showWhen: paid, defaultValue: str(rec?.clientPrice ?? "") },
    { name: "clientCurrency", label: f.clientCurrency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, showWhen: paid, defaultValue: str(rec?.clientCurrency ?? "USD") },
    { name: "cycle", label: f.cycle, type: "select", options: opts(CYCLES, t.enums.cycle), half: true, defaultValue: str(rec?.cycle ?? "yearly") },
    { name: "nextDueAt", label: f.nextDueAt, type: "date", half: true, defaultValue: str(rec?.nextDueAt) },
    { name: "vendor", label: f.vendor, type: "text", optional: true, hint: f.vendorHint, half: true, defaultValue: str(rec?.vendor) },
    { name: "serverId", label: f.server, type: "select", optional: true, options: choices.servers, half: true, defaultValue: str(rec?.serverId) },
    { name: "occurredOn", label: f.occurredOn, type: "date", defaultValue: str(rec?.occurredOn ?? todayCairo()) },
    { name: "notes", label: f.notes, type: "textarea", optional: true, defaultValue: str(rec?.notes) },
  ];
}

// ───────── money ─────────

/** "Zeyad InstaPay" or "Payoneer (USD)" so a USD wallet is never picked by mistake. */
export const walletLabel = (w: { name: string; currency: string }) => (w.currency === "EGP" ? w.name : `${w.name} (${w.currency})`);

type WalletOpt = { id: string; name: string; currency: string };
const walletOpts = (ws: WalletOpt[]): Opt[] => ws.map((w) => ({ value: w.id, label: walletLabel(w) }));
const hasUsd = (ws: WalletOpt[]) => ws.some((w) => w.currency === "USD");

export function walletFields(t: Dict, partners: Opt[], rec?: Rec): FieldDef[] {
  const f = t.money.wallets.fields;
  const fields: FieldDef[] = [
    { name: "name", label: f.name, type: "text", placeholder: f.namePlaceholder, defaultValue: str(rec?.name) },
    { name: "kind", label: f.kind, type: "select", options: opts(WALLET_KINDS, t.enums.walletKind), half: true, defaultValue: str(rec?.kind ?? "instapay") },
    { name: "currency", label: f.currency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, defaultValue: str(rec?.currency ?? "EGP") },
    { name: "holderPartnerId", label: f.holder, type: "select", options: [{ value: "", label: f.holderCompany }, ...partners], defaultValue: str(rec?.holderPartnerId) },
    { name: "openingBalance", label: f.openingBalance, type: "money", placeholder: "0", half: true, defaultValue: str(rec?.openingBalance ?? "0") },
    { name: "openingOn", label: f.openingOn, type: "date", half: true, defaultValue: str(rec?.openingOn ?? todayCairo()) },
  ];
  // the hint belongs to the pair; attach it to the date so it sits under both labels
  fields[fields.length - 1].hint = f.openingHint;
  if (rec) {
    fields.push({
      name: "active",
      label: f.active,
      type: "select",
      options: [
        { value: "true", label: f.activeYes },
        { value: "false", label: f.activeNo },
      ],
      defaultValue: String(rec.active ?? true),
    });
  }
  return fields;
}

export function paymentFields(
  t: Dict,
  c: { clients: Opt[]; engagements: Opt[]; cycles: Opt[]; invoices?: Opt[]; wallets: WalletOpt[]; back?: string },
  rec?: Rec,
): FieldDef[] {
  const f = t.money.payment.fields;
  const invoices = c.invoices ?? [];
  return [
    { name: "clientId", label: f.client, type: "select", options: c.clients, defaultValue: str(rec?.clientId ?? c.clients[0]?.value) },
    { name: "engagementId", label: f.engagement, type: "select", optional: true, options: c.engagements, defaultValue: str(rec?.engagementId) },
    ...(c.cycles.length
      ? [{ name: "renewalCycleId", label: f.cycle, type: "select", optional: true, options: c.cycles, defaultValue: str(rec?.renewalCycleId) } as FieldDef]
      : []),
    ...(invoices.length
      ? [{ name: "invoiceId", label: f.invoice, type: "select", optional: true, options: invoices, defaultValue: str(rec?.invoiceId) } as FieldDef]
      : []),
    { name: "amount", label: f.amount, type: "money", placeholder: "1500", half: true, defaultValue: str(rec?.amount) },
    { name: "currency", label: f.currency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, defaultValue: str(rec?.currency ?? "EGP") },
    { name: "fxRate", label: f.fxRate, type: "rate", optional: true, hint: f.fxHint, placeholder: "50.75", showWhen: { field: "currency", is: "USD" }, defaultValue: rec?.currency === "USD" ? str(rec?.fxRate) : "" },
    { name: "walletId", label: f.wallet, type: "select", options: walletOpts(c.wallets), defaultValue: str(rec?.walletId ?? c.wallets[0]?.id) },
    { name: "receivedAt", label: f.receivedAt, type: "date", half: true, defaultValue: str(rec?.receivedAt ?? todayCairo()) },
    { name: "methodNote", label: f.methodNote, type: "text", optional: true, half: true, defaultValue: str(rec?.methodNote) },
    { name: "note", label: f.note, type: "textarea", optional: true, defaultValue: str(rec?.note) },
    { name: "back", label: "", type: "hidden", defaultValue: c.back ?? "" },
  ];
}

export function expenseFields(
  t: Dict,
  c: { categories: Opt[]; sources: Opt[]; cycles: Opt[]; servers: Opt[]; back?: string },
  rec?: Rec,
): FieldDef[] {
  const f = t.money.expense.fields;
  const source = rec?.paidFromWalletId ? `w:${rec.paidFromWalletId}` : rec?.paidByPartnerId ? `p:${rec.paidByPartnerId}` : str(rec?.source ?? c.sources[0]?.value);
  return [
    { name: "category", label: f.category, type: "select", options: c.categories, half: true, defaultValue: str(rec?.category ?? c.categories[0]?.value) },
    { name: "payee", label: f.payee, type: "text", optional: true, half: true, defaultValue: str(rec?.payee) },
    { name: "amount", label: f.amount, type: "money", placeholder: "350", half: true, defaultValue: str(rec?.amount) },
    { name: "currency", label: f.currency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, defaultValue: str(rec?.currency ?? "EGP") },
    { name: "fxRate", label: f.fxRate, type: "rate", optional: true, hint: f.fxHint, placeholder: "50.75", showWhen: { field: "currency", is: "USD" }, defaultValue: rec?.currency === "USD" ? str(rec?.fxRate) : "" },
    { name: "source", label: f.source, type: "select", options: c.sources, defaultValue: source },
    {
      name: "chargedTo",
      label: f.chargedTo,
      type: "select",
      hint: t.money.expense.chargedHint,
      options: [
        { value: "month", label: t.money.expense.month },
        { value: "treasury", label: t.money.expense.treasury },
      ],
      defaultValue: str(rec?.chargedTo ?? "month"),
    },
    { name: "paidAt", label: f.paidAt, type: "date", defaultValue: str(rec?.paidAt ?? todayCairo()) },
    ...(c.cycles.length
      ? [{ name: "renewalCycleId", label: f.cycle, type: "select", optional: true, options: c.cycles, defaultValue: str(rec?.renewalCycleId) } as FieldDef]
      : []),
    ...(c.servers.length
      ? [{ name: "serverId", label: f.server, type: "select", optional: true, options: c.servers, defaultValue: str(rec?.serverId) } as FieldDef]
      : []),
    { name: "note", label: f.note, type: "textarea", optional: true, defaultValue: str(rec?.note) },
    { name: "back", label: "", type: "hidden", defaultValue: c.back ?? "" },
  ];
}

export function transferFields(t: Dict, wallets: WalletOpt[], rec?: Rec): FieldDef[] {
  const f = t.money.transfer.fields;
  const fields: FieldDef[] = [
    { name: "fromWalletId", label: f.from, type: "select", options: walletOpts(wallets), half: true, defaultValue: str(rec?.fromWalletId ?? wallets[0]?.id) },
    { name: "toWalletId", label: f.to, type: "select", options: walletOpts(wallets), half: true, defaultValue: str(rec?.toWalletId ?? wallets[1]?.id ?? wallets[0]?.id) },
    { name: "amount", label: f.amount, type: "money", placeholder: "1000", half: true, defaultValue: str(rec?.amount) },
    { name: "fee", label: f.fee, type: "money", optional: true, placeholder: "0", half: true, hint: f.feeHint, defaultValue: str(rec?.fee ?? "") },
  ];
  if (hasUsd(wallets)) fields.push({ name: "fxRate", label: f.fxRate, type: "rate", optional: true, hint: t.money.payment.fields.fxHint, placeholder: "50.75", defaultValue: rec?.currency === "USD" ? str(rec?.fxRate) : "" });
  fields.push(
    { name: "occurredOn", label: f.occurredOn, type: "date", defaultValue: str(rec?.occurredOn ?? todayCairo()) },
    { name: "note", label: f.note, type: "textarea", optional: true, defaultValue: str(rec?.note) },
  );
  return fields;
}

export function payoutFields(
  t: Dict,
  c: { partnerId: string; wallets: WalletOpt[]; direction: "out" | "in"; loan?: boolean; back?: string },
  rec?: Rec,
): FieldDef[] {
  const f = t.money.payouts.fields;
  const fields: FieldDef[] = [
    // Always the signed-in partner: accounts are private, so nobody records for someone else.
    { name: "partnerId", label: "", type: "hidden", defaultValue: c.partnerId },
    { name: "walletId", label: c.direction === "out" ? f.walletOut : f.walletIn, type: "select", options: walletOpts(c.wallets), defaultValue: str(rec?.walletId ?? c.wallets[0]?.id) },
    { name: "amount", label: f.amount, type: "money", placeholder: "1000", half: true, defaultValue: str(rec?.amount) },
    { name: "occurredOn", label: f.occurredOn, type: "date", half: true, defaultValue: str(rec?.occurredOn ?? todayCairo()) },
  ];
  if (hasUsd(c.wallets)) fields.push({ name: "fxRate", label: f.fxRate, type: "rate", optional: true, hint: t.money.payment.fields.fxHint, placeholder: "50.75", defaultValue: rec?.currency === "USD" ? str(rec?.fxRate) : "" });
  if (!c.loan) fields.push({ name: "direction", label: "", type: "hidden", defaultValue: c.direction });
  fields.push(
    { name: "note", label: f.note, type: "textarea", optional: true, hint: c.loan ? t.money.treasury.loanHint : undefined, defaultValue: str(rec?.note) },
    { name: "back", label: "", type: "hidden", defaultValue: c.back ?? "" },
  );
  return fields;
}

export function adjustmentFields(t: Dict, partner: Opt | null, opening = false): FieldDef[] {
  const f = t.money.treasury.fields;
  return [
    ...(partner ? [{ name: "partnerId", label: "", type: "hidden", defaultValue: partner.value } as FieldDef] : []),
    ...(opening
      ? [{ name: "sign", label: "", type: "hidden", defaultValue: "plus" } as FieldDef]
      : [
          {
            name: "sign",
            label: f.sign,
            type: "select",
            options: [
              { value: "plus", label: f.plus },
              { value: "minus", label: f.minus },
            ],
            half: true,
            defaultValue: "plus",
          } as FieldDef,
        ]),
    { name: "amount", label: f.amount, type: "money", placeholder: "1000", half: !opening },
    { name: "occurredOn", label: f.occurredOn, type: "date", defaultValue: todayCairo() },
    { name: "note", label: f.note, type: "textarea", defaultValue: opening ? t.money.treasury.opening : "" },
  ];
}

export function quickSaleFields(t: Dict, clients: Opt[], wallets: WalletOpt[]): FieldDef[] {
  const f = t.money.quick.fields;
  return [
    { name: "clientId", label: f.client, type: "select", optional: true, options: clients },
    { name: "clientName", label: f.clientName, type: "text", optional: true },
    { name: "type", label: f.type, type: "select", options: opts(ENGAGEMENT_TYPES, t.enums.engagementType), half: true, defaultValue: "invitation" },
    { name: "amount", label: f.amount, type: "money", placeholder: "500", half: true },
    { name: "title", label: f.title, type: "text", placeholder: f.titlePlaceholder },
    { name: "walletId", label: f.wallet, type: "select", options: walletOpts(wallets), half: true, defaultValue: wallets[0]?.id },
    { name: "receivedAt", label: f.receivedAt, type: "date", half: true, defaultValue: todayCairo() },
    ...subscriptionFields(t, { firstDue: true }),
  ];
}

/** A money row's note; an expense category key (used as a default note) or a note the app wrote shows in the reader's language. */
export function moneyNote(t: Dict, note: string | null | undefined): string | null {
  if (!note) return null;
  // Notes the app itself writes when a month is closed or reopened, and by the 2026 import.
  if (note === "Settled before the app started") return t.money.notes.settled;
  const auto = /^(Close|Reopen) (\d{4}-\d{2})(?:: ([\s\S]*))?$/.exec(note);
  if (auto) return [`${auto[1] === "Close" ? t.money.notes.close : t.money.notes.reopen} ${auto[2]}`, auto[3]].filter(Boolean).join(": ");
  return (t.enums.expenseCategory as Record<string, string>)[note] ?? note;
}
