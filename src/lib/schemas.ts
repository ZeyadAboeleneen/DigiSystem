// Validation shared by every form (spec §6.6). Error messages are keys into dict.errors,
// so the same rule speaks English or Arabic. Used on the server; the form mirrors the
// simple checks client-side for inline feedback.
import { z } from "zod";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

/** Arabic/Persian digits and thousands separators → plain ASCII number text. */
export function normalizeNumber(v: string) {
  return v
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٬,\s]/g, "")
    .replace(/٫/g, ".");
}

const text = (max = 200) => z.string().trim().max(max, { error: "too_long" });
const req = (max = 200) => text(max).min(1, { error: "required" });
const opt = (max = 200) => text(max).transform((v) => (v === "" ? null : v));

const money = z
  .string()
  .transform(normalizeNumber)
  .refine((v) => MONEY.test(v), { error: "invalid_amount" });

const day = z.string().refine((v) => DAY.test(v), { error: "invalid_date" });
const optDay = z
  .string()
  .refine((v) => v === "" || DAY.test(v), { error: "invalid_date" })
  .transform((v) => (v === "" ? null : v));
const optId = z
  .string()
  .optional()
  .default("")
  .refine((v) => v === "" || UUID.test(v), { error: "invalid_choice" })
  .transform((v) => (v === "" ? null : v));
const optEmail = z
  .string()
  .trim()
  .refine((v) => v === "" || z.email().safeParse(v).success, { error: "invalid_email" })
  .transform((v) => (v === "" ? null : v.toLowerCase()));
const optUrl = z
  .string()
  .trim()
  .refine((v) => v === "" || /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v), { error: "invalid_url" })
  .transform((v) => (v === "" ? null : v));

const oneOf = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { error: "invalid_choice" });

export const CURRENCIES = ["EGP", "USD"] as const;
export const CLIENT_STATUS = ["active", "paused", "archived"] as const;
export const ENGAGEMENT_TYPES = ["website", "system", "both", "invitation", "other"] as const;
export const ENGAGEMENT_SIZES = ["small", "medium", "large"] as const;
/** Sold work. The other two groups are offers (spec Phase 8) and never count as money. */
export const JOB_STATUS = ["in_progress", "delivered", "cancelled"] as const;
export const OFFER_OPEN = ["lead", "offer_sent"] as const;
export const ASSET_KINDS = ["website", "system", "domain", "subscription", "other"] as const;
export const ASSET_STATUS = ["active", "suspended", "expired"] as const;
export const RENEWED_BY = ["digitiva", "client"] as const;
export const CYCLES = ["monthly", "two_months", "quarterly", "half_yearly", "yearly"] as const;
export type Cycle = (typeof CYCLES)[number];

export const clientSchema = z.object({
  name: req(120),
  company: opt(120),
  phone: opt(40).transform((v) => (v ? normalizeNumber(v) : v)),
  email: optEmail,
  firstWorkAt: optDay,
  status: oneOf(CLIENT_STATUS).default("active"),
  notes: opt(2000),
});

/** Extra business details typed by a partner: a JSON list of {label, value}. Fully empty rows are dropped. */
const extraDetails = z
  .string()
  .default("[]")
  .transform((v, ctx) => {
    try {
      const rows = z.array(z.object({ label: z.string().trim().max(60), value: z.string().trim().max(200) })).max(10).parse(JSON.parse(v));
      const used = rows.filter((r) => r.label || r.value);
      if (used.every((r) => r.label && r.value)) return used;
      ctx.addIssue({ code: "custom", message: "extra_incomplete" });
    } catch {
      ctx.addIssue({ code: "custom", message: "too_long" });
    }
    return z.NEVER;
  });

export const businessSchema = z.object({
  name: req(120),
  name_en: opt(120),
  address: opt(200),
  phone: opt(40),
  email: optEmail,
  site: opt(120),
  extra: extraDetails,
});

/** "Is there a subscription?": the period picks yes, and then a price is needed. The first date may be left out. */
const subscription = {
  subCycle: z
    .string()
    .optional()
    .default("")
    .refine((v) => v === "" || (CYCLES as readonly string[]).includes(v), { error: "invalid_choice" })
    .transform((v) => (v === "" ? null : (v as Cycle))),
  subPrice: z
    .string()
    .optional()
    .default("")
    .transform((v) => normalizeNumber(v) || null)
    .refine((v) => v === null || (MONEY.test(v) && Number(v) > 0), { error: "invalid_amount" }),
  subFirstDue: optDay.optional().default(null),
};
const subPriced = (v: { subCycle: Cycle | null; subPrice: string | null }) => !v.subCycle || !!v.subPrice;
const subError = { error: "required", path: ["subPrice"] };

const engagementShape = z.object({
  type: oneOf(ENGAGEMENT_TYPES),
  title: req(160),
  size: z
    .string()
    .refine((v) => v === "" || (ENGAGEMENT_SIZES as readonly string[]).includes(v), { error: "invalid_choice" })
    .transform((v) => (v === "" ? null : (v as (typeof ENGAGEMENT_SIZES)[number]))),
  price: money,
  currency: oneOf(CURRENCIES),
  status: oneOf(JOB_STATUS),
  deliveredAt: optDay,
  occurredOn: day,
  scopeNotes: opt(4000),
  ...subscription,
});
export const engagementSchema = engagementShape.refine(subPriced, subError);

/** A possible client's offer. Its price may wait until an offer is really sent. */
export const offerSchema = z
  .object({
    clientId: optId,
    clientName: opt(120).optional().default(null),
    clientPhone: opt(40)
      .transform((v) => (v ? normalizeNumber(v) : v))
      .optional()
      .default(null),
    type: oneOf(ENGAGEMENT_TYPES),
    title: req(160),
    size: engagementShape.shape.size,
    price: z
      .string()
      .transform((v) => normalizeNumber(v) || "0")
      .refine((v) => MONEY.test(v), { error: "invalid_amount" }),
    currency: oneOf(CURRENCIES),
    status: oneOf(OFFER_OPEN),
    followUpAt: optDay,
    scopeNotes: opt(4000),
    subCycle: subscription.subCycle,
    subPrice: subscription.subPrice,
  })
  .refine(subPriced, subError)
  // A subscription alone is an offer too.
  .refine((v) => v.status === "lead" || Number(v.price) > 0 || !!v.subCycle, { error: "offer_price", path: ["price"] });

export const serverSchema = z.object({
  name: req(120),
  provider: opt(120),
  ip: opt(64),
  region: opt(64),
  monthlyCost: money,
  costCurrency: oneOf(CURRENCIES),
  notes: opt(2000),
});

export const assetSchema = z.object({
  kind: oneOf(ASSET_KINDS),
  name: req(160),
  url: optUrl,
  engagementId: optId,
  serverId: optId,
  provider: opt(120),
  status: oneOf(ASSET_STATUS),
  occurredOn: day,
  notes: opt(2000),
});

export const renewalSchema = z
  .object({
    name: req(160),
    vendor: opt(120),
    clientId: optId,
    assetId: optId,
    engagementId: optId,
    serverId: optId,
    renewedBy: oneOf(RENEWED_BY),
    // Hidden (not submitted) when the client renews it; treated as 0.
    costAmount: money.optional().default("0"),
    costCurrency: oneOf(CURRENCIES).optional().default("EGP"),
    clientPrice: money.optional().default("0"),
    clientCurrency: oneOf(CURRENCIES).optional().default("EGP"),
    cycle: oneOf(CYCLES),
    nextDueAt: day,
    occurredOn: day,
    notes: opt(2000),
  })
  .transform((r) =>
    r.renewedBy === "client" ? { ...r, costAmount: "0", clientPrice: "0" } : r,
  );

// ───────── money (spec §4.6–§4.10, §6.6) ─────────

export const WALLET_KINDS = ["instapay", "vodafone_cash", "bank", "cash", "card", "other"] as const;
export const CHARGED_TO = ["month", "treasury"] as const;
export const DIRECTIONS = ["out", "in"] as const;
export const SIGNS = ["plus", "minus"] as const;
/** Default expense categories; the list itself lives in settings (expense_categories). */
export const EXPENSE_CATEGORIES = ["servers", "domains", "subscriptions", "ads", "salaries", "printing", "equipment", "other"] as const;

const oneName = opt(60);
/** A category needs a name in at least one language; the other shows the same one. */
export const categorySchema = z.object({ en: oneName, ar: oneName }).refine((v) => v.en || v.ar, { error: "required", path: ["ar"] });

export const WHATSAPP_KINDS = ["renewal", "invoice"] as const;
export const WHATSAPP_BLANKS = ["client", "item", "amount", "date"] as const;
/** A message may only use the known {blanks}: a misspelt one would reach the client as it is. */
const message = opt(1000)
  .transform((v) => v && v.replace(/\r\n?/g, "\n"))
  .refine((v) => [...(v ?? "").matchAll(/\{([^{}]*)\}/g)].every((x) => (WHATSAPP_BLANKS as readonly string[]).includes(x[1])), { error: "unknown_blank" });
export const whatsappSchema = z.object({ renewal_ar: message, renewal_en: message, invoice_ar: message, invoice_en: message });

const RATE = /^\d{1,6}(\.\d{1,4})?$/;
const id = z.string().refine((v) => UUID.test(v), { error: "required" });
const optRate = z
  .string()
  .optional()
  .default("")
  .transform(normalizeNumber)
  .refine((v) => v === "" || (RATE.test(v) && Number(v) > 0), { error: "invalid_rate" })
  .transform((v) => (v === "" ? null : v));
const positive = money.refine((v) => Number(v) > 0, { error: "invalid_amount" });

export const walletSchema = z.object({
  name: req(80),
  kind: oneOf(WALLET_KINDS),
  currency: oneOf(CURRENCIES),
  holderPartnerId: optId,
  openingBalance: money,
  openingOn: day,
  active: z.enum(["true", "false"]).optional().default("true"),
});

export const paymentSchema = z.object({
  clientId: id,
  engagementId: optId,
  renewalCycleId: optId,
  invoiceId: optId,
  walletId: id,
  amount: positive,
  currency: oneOf(CURRENCIES),
  fxRate: optRate,
  receivedAt: day,
  methodNote: opt(120),
  note: opt(1000),
});

/** source is one select: "w:<wallet id>" or "p:<partner id>", so an expense always has exactly one. */
export const expenseSchema = z.object({
  category: req(60),
  payee: opt(120),
  amount: positive,
  currency: oneOf(CURRENCIES),
  fxRate: optRate,
  paidAt: day,
  source: z.string().refine((v) => /^[wp]:/.test(v) && UUID.test(v.slice(2)), { error: "required" }),
  chargedTo: oneOf(CHARGED_TO),
  renewalCycleId: optId,
  serverId: optId,
  note: opt(1000),
});

export const transferSchema = z.object({
  fromWalletId: id,
  toWalletId: id,
  amount: positive,
  fee: money.optional().default("0"),
  fxRate: optRate,
  occurredOn: day,
  note: opt(1000),
});

export const payoutSchema = z.object({
  partnerId: id,
  walletId: id,
  direction: oneOf(DIRECTIONS),
  amount: positive,
  fxRate: optRate,
  occurredOn: day,
  note: opt(1000),
});

export const treasuryLoanSchema = z.object({
  partnerId: id,
  walletId: id,
  amount: positive,
  fxRate: optRate,
  occurredOn: day,
  note: opt(1000),
});

/** A signed correction (treasury or a partner balance). Always needs a note. */
export const adjustmentSchema = z.object({
  partnerId: optId,
  sign: oneOf(SIGNS),
  amount: positive,
  occurredOn: day,
  note: req(500),
});

export const treasuryPctSchema = z.object({
  pct: z
    .string()
    .transform(normalizeNumber)
    .refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100, { error: "invalid_pct" }),
  fromMonth: z.string().refine((v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v), { error: "invalid_date" }),
});

export const fxSchema = z.object({
  date: day,
  usdEgp: z
    .string()
    .transform(normalizeNumber)
    .refine((v) => RATE.test(v) && Number(v) > 0, { error: "invalid_rate" }),
});

/** Quick sale (spec §4.2): an existing client or a new name, one engagement, one payment. */
export const quickSaleSchema = z
  .object({
    clientId: optId,
    clientName: opt(120),
    type: oneOf(ENGAGEMENT_TYPES),
    title: req(160),
    amount: positive,
    walletId: id,
    receivedAt: day,
    ...subscription,
  })
  .refine(subPriced, subError)
  .refine((v) => v.clientId || v.clientName, { error: "client_or_name", path: ["clientName"] });

// ───────── documents (spec §4.12) ─────────

const qty = z
  .string()
  .transform(normalizeNumber)
  .refine((v) => /^\d{1,6}(\.\d{1,2})?$/.test(v) && Number(v) > 0, { error: "invalid_qty" });

export const invoiceLineSchema = z.object({
  description: req(300),
  qty,
  unitPrice: money,
});

/** Lines arrive as one JSON field from the line editor. */
export const invoiceSchema = z
  .object({
    clientId: id,
    engagementId: optId,
    renewalCycleId: optId,
    currency: oneOf(CURRENCIES),
    issuedAt: day,
    dueAt: day,
    note: opt(1000),
    lines: z.string().transform((raw, ctx) => {
      try {
        const parsed = z.array(invoiceLineSchema).min(1).max(50).safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
      } catch {}
      ctx.addIssue({ code: "custom", message: "invalid_lines" });
      return z.NEVER;
    }),
  })
  .refine((v) => v.dueAt >= v.issuedAt, { error: "due_before_issue", path: ["dueAt"] });

export const contractTemplateSchema = z.object({
  name: req(120),
  body: req(100_000),
  active: z.enum(["true", "false"]).optional().default("true"),
});

export type FieldErrors = Record<string, string>;

/** zod issues → { field: translated message } using dict.errors. */
export function toFieldErrors(error: z.ZodError, messages: Record<string, string>): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = messages[issue.message] ?? messages.generic;
  }
  return out;
}
