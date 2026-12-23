import "server-only";
import { hashToken, sign } from "@/lib/auth";
import { clientOrigin } from "@/lib/client-host";
import { db } from "@/lib/db";
import { invoicePaid } from "@/lib/invoices";
import { latestFx, pi } from "@/lib/money";

// The private link of one client (spec Phase 9). The token is made from AUTH_SECRET and the link's own
// random id, so a partner can copy it again later while the database holds only its hash.

const LINK_YEARS = 1;

export const linkToken = (linkId: string) => sign(`client-link:${linkId}`);

export function linkExpiry() {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() + LINK_YEARS);
  return d;
}

/** For partners: the client's working link, or null. `url` is null if AUTH_SECRET changed since it was made. */
export async function activeLink(clientId: string) {
  const origin = clientOrigin();
  const link = await db.clientLink.findFirst({
    where: { clientId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!link) return null;
  const token = linkToken(link.id);
  return { expiresAt: link.expiresAt, url: origin && hashToken(token) === link.tokenHash ? `${origin.origin}/c/${token}` : null };
}

/** For the public page: whose link this is. Wrong, expired and switched-off links all give null. */
export async function resolveLink(token: string) {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const link = await db.clientLink.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, clientId: true, revokedAt: true, expiresAt: true },
  });
  if (!link || link.revokedAt || link.expiresAt <= new Date()) return null;
  return { id: link.id, clientId: link.clientId, expiresAt: link.expiresAt };
}

/**
 * Everything the client's page may show. Each query names its client and picks its columns one by one:
 * costs, margins, notes, wallets and partners are never even read.
 */
export async function clientView(clientId: string) {
  const [client, invoices, renewals, payments, fx] = await Promise.all([
    db.client.findUnique({ where: { id: clientId }, select: { name: true } }),
    db.invoice.findMany({
      where: { clientId, status: { in: ["issued", "paid"] } },
      select: {
        id: true,
        number: true,
        issuedAt: true,
        dueAt: true,
        total: true,
        currency: true,
        payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } },
      },
      orderBy: [{ issuedAt: "desc" }, { seq: "desc" }],
    }),
    db.renewal.findMany({
      where: { clientId, active: true },
      select: {
        name: true,
        renewedBy: true,
        clientPrice: true,
        clientCurrency: true,
        cycle: true,
        cycles: {
          where: { status: { in: ["upcoming", "due", "paid_cost", "collected"] } },
          select: { dueAt: true, status: true },
          orderBy: { dueAt: "asc" },
          take: 1,
        },
      },
    }),
    db.payment.findMany({
      where: { clientId, deletedAt: null },
      select: { amount: true, currency: true, receivedAt: true },
      orderBy: { receivedAt: "desc" },
    }),
    latestFx(),
  ]);
  if (!client) return null;
  const left = { EGP: 0, USD: 0 };
  return {
    name: client.name,
    invoices: invoices.map((i) => {
      const total = pi(i.total);
      const paid = Math.min(total, invoicePaid(i, i.payments, fx?.rate ?? null));
      left[i.currency] += total - paid;
      return { id: i.id, number: i.number, issuedAt: i.issuedAt, dueAt: i.dueAt, currency: i.currency, total, paid, left: total - paid };
    }),
    left,
    renewals: renewals
      .flatMap((r) =>
        r.cycles.map((c) => ({
          name: r.name,
          dueAt: c.dueAt,
          price: pi(r.clientPrice),
          currency: r.clientCurrency,
          every: r.cycle,
          byClient: r.renewedBy === "client",
          paid: c.status === "collected",
        })),
      )
      .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime()),
    payments: payments.map((p) => ({ amount: pi(p.amount), currency: p.currency, receivedAt: p.receivedAt })),
  };
}

/** An invoice this client may download: their own, and really issued. */
export async function ownsInvoice(clientId: string, invoiceId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) return false;
  const found = await db.invoice
    .findFirst({ where: { id: invoiceId, clientId, status: { in: ["issued", "paid"] } }, select: { id: true } })
    .catch(() => null);
  return !!found;
}
