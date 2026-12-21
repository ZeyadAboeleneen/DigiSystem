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
  ENGAGEMENT_STATUS,
  ENGAGEMENT_TYPES,
  RENEWED_BY,
} from "@/lib/schemas";

// Field lists per entity, in the current language. Defaults come from the record being
// edited, or smart defaults for a new one (today's date, EGP, the most common choice).

type Opt = { value: string; label: string };
type Rec = Record<string, unknown>;

const opts = (values: readonly string[], labels: Record<string, string>): Opt[] =>
  values.map((v) => ({ value: v, label: labels[v] ?? v }));

const str = (v: unknown) => (v === null || v === undefined ? "" : v instanceof Date ? toDay(v) : String(v));

export function formLabels(t: Dict): FormLabels {
  return { optional: t.app.optional, cancel: t.app.cancel, saving: t.app.saving, errors: t.errors };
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

export function engagementFields(t: Dict, rec?: Rec): FieldDef[] {
  const f = t.engagements.fields;
  return [
    { name: "type", label: f.type, type: "select", options: opts(ENGAGEMENT_TYPES, t.enums.engagementType), defaultValue: str(rec?.type ?? "website") },
    { name: "title", label: f.title, type: "text", hint: f.titleHint, defaultValue: str(rec?.title) },
    { name: "price", label: f.price, type: "money", placeholder: "1500", half: true, defaultValue: str(rec?.price) },
    { name: "currency", label: f.currency, type: "select", options: opts(CURRENCIES, t.enums.currency), half: true, defaultValue: str(rec?.currency ?? "EGP") },
    { name: "status", label: f.status, type: "select", options: opts(ENGAGEMENT_STATUS, t.enums.engagementStatus), half: true, defaultValue: str(rec?.status ?? "in_progress") },
    { name: "size", label: f.size, type: "select", optional: true, options: opts(ENGAGEMENT_SIZES, t.enums.engagementSize), half: true, defaultValue: str(rec?.size) },
    { name: "occurredOn", label: f.occurredOn, type: "date", half: true, defaultValue: str(rec?.occurredOn ?? todayCairo()) },
    { name: "deliveredAt", label: f.deliveredAt, type: "date", optional: true, half: true, defaultValue: str(rec?.deliveredAt) },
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
  choices: { clients: Opt[]; assets: Opt[]; servers: Opt[] },
  rec?: Rec,
): FieldDef[] {
  const f = t.renewals.fields;
  const paid = { field: "renewedBy", is: "digitiva" };
  return [
    { name: "name", label: f.name, type: "text", hint: f.nameHint, defaultValue: str(rec?.name) },
    { name: "renewedBy", label: f.renewedBy, type: "select", options: opts(RENEWED_BY, t.enums.renewedBy), defaultValue: str(rec?.renewedBy ?? "digitiva") },
    { name: "clientId", label: f.client, type: "select", optional: true, options: choices.clients, half: true, defaultValue: str(rec?.clientId) },
    { name: "assetId", label: f.asset, type: "select", optional: true, options: choices.assets, half: true, defaultValue: str(rec?.assetId) },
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
