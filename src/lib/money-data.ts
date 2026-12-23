import "server-only";
import type { Dict } from "@/i18n/en";
import { categoryName, listCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { formatDate, type Lang } from "@/lib/format";
import { JOB_STATUS, OFFER_OPEN } from "@/lib/schemas";

// Option lists for the money forms, in the current language.

type Opt = { value: string; label: string };

export async function activeWallets() {
  return db.wallet.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, currency: true } });
}

export async function partnerOptions(): Promise<Opt[]> {
  const partners = await db.partner.findMany({ where: { activeTo: null }, orderBy: { name: "asc" } });
  return partners.map((p) => ({ value: p.id, label: p.name }));
}

export async function clientOptions(): Promise<Opt[]> {
  const clients = await db.client.findMany({ where: { status: { not: "archived" } }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return clients.map((c) => ({ value: c.id, label: c.name }));
}

/** Sold jobs. Only a contract may also be written for an offer that isn't agreed yet. */
export async function engagementOptions(clientId?: string, withOffers = false): Promise<Opt[]> {
  const rows = await db.engagement.findMany({
    where: clientId
      ? { clientId, status: { in: withOffers ? [...JOB_STATUS, ...OFFER_OPEN] : [...JOB_STATUS] } }
      : { status: { in: ["in_progress", "delivered"] } },
    orderBy: { occurredOn: "desc" },
    include: { client: { select: { name: true } } },
    take: 200,
  });
  return rows.map((e) => ({ value: e.id, label: clientId ? e.title : `${e.title} — ${e.client.name}` }));
}

/** Cycles still open (or the one being edited), labelled "Domain x — 31 Dec 2026". */
/** Open renewal cycles we charge for, with the client each belongs to (so forms can filter by client). */
export async function cycleOptions(lang: Lang, include?: string | null): Promise<(Opt & { clientId: string | null })[]> {
  const rows = await db.renewalCycle.findMany({
    where: {
      OR: [{ status: { in: ["upcoming", "due", "paid_cost", "collected"] }, renewal: { renewedBy: "digitiva" } }, ...(include ? [{ id: include }] : [])],
    },
    include: { renewal: { select: { name: true, clientId: true } } },
    orderBy: { dueAt: "asc" },
    take: 200,
  });
  return rows.map((c) => ({ value: c.id, label: `${c.renewal.name} — ${formatDate(c.dueAt, lang)}`, clientId: c.renewal.clientId }));
}

export async function serverOptions(): Promise<Opt[]> {
  const rows = await db.server.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return rows.map((s) => ({ value: s.id, label: s.name }));
}

/** The categories in use, plus the one an edited expense already has even if it was hidden since. */
export async function categoryOptions(lang: Lang, current?: string | null): Promise<Opt[]> {
  const all = await listCategories();
  const list = all.filter((c) => !c.hidden || c.key === current);
  if (current && !all.some((c) => c.key === current)) list.push({ key: current });
  return list.map((c) => ({ value: c.key, label: categoryName(c, lang) }));
}

/** t must come from withCategories(), or renamed categories show their old name. */
export const categoryLabel = (t: Dict, key: string) => t.enums.expenseCategory[key] ?? key;

/** "Paid from": every active wallet, then each partner paying out of pocket. */
export async function sourceOptions(t: Dict): Promise<Opt[]> {
  const [wallets, partners] = await Promise.all([activeWallets(), partnerOptions()]);
  return [
    ...wallets.map((w) => ({ value: `w:${w.id}`, label: w.currency === "EGP" ? w.name : `${w.name} (${w.currency})` })),
    ...partners.map((p) => ({ value: `p:${p.value}`, label: t.money.expense.personally.replace("{name}", p.label) })),
  ];
}

/** Invoices a payment can go toward: issued and not void (or the one being edited). */
export async function invoiceOptions(clientId?: string, include?: string | null): Promise<Opt[]> {
  const rows = await db.invoice.findMany({
    where: {
      OR: [{ status: "issued", ...(clientId ? { clientId } : {}) }, ...(include ? [{ id: include }] : [])],
    },
    include: { client: { select: { name: true } } },
    orderBy: { issuedAt: "desc" },
    take: 200,
  });
  return rows.map((i) => ({ value: i.id, label: clientId ? i.number : `${i.number} — ${i.client.name}` }));
}
