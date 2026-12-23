// How a notification reads, in the reader's language. Shared by the in-app list and Web Push,
// so both say the same thing. No server-only imports here.
import type { Dict } from "@/i18n/en";
import { fmt, formatMoney, formatMonth, type Lang } from "@/lib/format";

export type NotificationData = Record<string, string | number | null | undefined>;

export function notificationText(
  n: { kind: string; data: unknown },
  t: Dict,
  lang: Lang,
): { title: string; body: string } {
  const d = (n.data ?? {}) as NotificationData;
  const k = t.notifications.kinds;
  const money = (amount: unknown, currency: unknown) =>
    amount === null || amount === undefined ? "" : formatMoney(Number(amount), String(currency ?? "EGP"), lang);
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

  switch (n.kind) {
    case "renewal_due": {
      const days = Number(d.days ?? 0);
      const when = days <= 0 ? k.today : days === 1 ? k.tomorrow : fmt(k.inDays, { days });
      const parts: string[] = [];
      if (d.renewedBy === "client") parts.push(k.clientRenews);
      else {
        if (Number(d.cost) > 0) parts.push(fmt(k.wePay, { amount: money(d.cost, d.costCurrency) }));
        if (Number(d.price) > 0) parts.push(fmt(k.weCollect, { amount: money(d.price, d.priceCurrency) }));
      }
      return {
        title: fmt(k.renewalDue, { name: s(d.name), when }),
        body: [s(d.client), parts.join(" · ")].filter(Boolean).join(" — "),
      };
    }
    case "renewal_overdue":
      return {
        title: fmt(k.renewalOverdue, { name: s(d.name), days: Math.abs(Number(d.days ?? 0)) }),
        body: [s(d.client), k.renewalOverdueBody].filter(Boolean).join(" — "),
      };
    case "invoice_overdue":
      return {
        title: fmt(k.invoiceOverdue, { number: s(d.number), client: s(d.client) }),
        body: fmt(k.invoiceOverdueBody, { amount: money(d.left, d.currency), days: Number(d.days ?? 0) }),
      };
    case "server_losing":
      return {
        title: fmt(k.serverLosing, { name: s(d.name) }),
        body: fmt(k.serverLosingBody, { cost: money(d.cost, "EGP"), charged: money(d.charged, "EGP") }),
      };
    case "client_quiet":
      return {
        title: fmt(k.clientQuiet, { name: s(d.name) }),
        body: fmt(k.clientQuietBody, { days: Number(d.days ?? 90) }),
      };
    case "follow_up":
      return {
        title: fmt(k.followUp, { client: s(d.client) }),
        body: [s(d.title), Number(d.price) > 0 ? money(d.price, d.currency) : ""].filter(Boolean).join(" — "),
      };
    case "month_not_closed":
      return {
        title: fmt(k.monthNotClosed, { month: formatMonth(s(d.month), lang) }),
        body: k.monthNotClosedBody,
      };
    default:
      return { title: t.notifications.title, body: "" };
  }
}
