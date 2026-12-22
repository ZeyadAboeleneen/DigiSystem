import "server-only";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { db } from "@/lib/db";
import { business, documentPage } from "@/lib/documents";
import { fmt, formatDate, formatMoney, formatMonth, type Lang } from "@/lib/format";
import { isMonthKey, pi, planClose } from "@/lib/money";
import { escapeHtml as e } from "@/lib/pdf";

// A closed month for one partner (spec Phase 7): the company's figures and that partner's own account.
// Accounts are private (§4.10): the caller passes the signed-in partner, never an id from the address,
// and nothing here names another partner or shows their share.

const LEDGER_ORDER = ["share", "paid_personally", "deposit", "loan_to_company_repaid", "payout", "treasury_loan_deducted", "treasury_loan", "loan_to_company", "adjustment"];

/** Null when the month isn't closed: an open month's figures can still change. */
export async function partnerReport(m: string, partnerId: string) {
  if (!isMonthKey(m)) return null;
  const plan = await planClose(m);
  if (!plan.locked) return null;
  const { start, end } = plan;
  const [before, rows, tBefore, tAfter] = await Promise.all([
    db.partnerLedger.aggregate({ where: { partnerId, occurredOn: { lt: start } }, _sum: { amountEgp: true } }),
    db.partnerLedger.groupBy({ by: ["kind"], where: { partnerId, occurredOn: { gte: start, lte: end } }, _sum: { amountEgp: true } }),
    db.treasuryMove.aggregate({ where: { occurredOn: { lt: start } }, _sum: { amountEgp: true } }),
    db.treasuryMove.aggregate({ where: { occurredOn: { lte: end } }, _sum: { amountEgp: true } }),
  ]);
  const opening = pi(before._sum.amountEgp);
  const lines = rows
    .map((r) => ({ kind: r.kind, amount: pi(r._sum.amountEgp) }))
    .filter((r) => r.amount !== 0)
    .sort((a, b) => LEDGER_ORDER.indexOf(a.kind) - LEDGER_ORDER.indexOf(b.kind));
  return {
    end,
    revenue: plan.revenue,
    expenses: plan.expenses,
    net: plan.net,
    split: plan.split,
    pct: plan.pct,
    companyShare: plan.companyShare,
    distributable: plan.distributable,
    deficit: plan.deficit,
    treasuryStart: pi(tBefore._sum.amountEgp),
    treasuryEnd: pi(tAfter._sum.amountEgp),
    opening,
    lines,
    closing: opening + lines.reduce((s, l) => s + l.amount, 0),
  };
}

export async function partnerReportHtml(m: string, me: { id: string; name: string }, lang: Lang) {
  const [r, biz] = await Promise.all([partnerReport(m, me.id), business()]);
  if (!r) return null;
  const t = lang === "ar" ? ar : en;
  const s = t.report;
  const ct = t.money.close;
  const month = formatMonth(m, lang);
  const money = (p: number) => e(formatMoney(p / 100, "EGP", lang));
  const row = (label: string, p: number, bold = false) => {
    const tag = bold ? "b" : "span";
    return `<tr><td><${tag}>${e(label)}</${tag}></td><td class="num"><${tag}>${money(p)}</${tag}></td></tr>`;
  };
  const table = (title: string, rows: string[]) => `<h2 style="font-size:12pt;color:#156FAC;margin:14px 0 2px">${e(title)}</h2><table class="tight"><tbody>${rows.join("")}</tbody></table>`;

  const body = `
<style>.tight{margin-top:2px}.tight td{padding-top:4px;padding-bottom:4px}</style>
<h1>${e(s.title)}</h1>
<div class="muted">${e(month)} · <bdi>${e(me.name)}</bdi></div>
${table(s.company, [
  row(t.money.revenue, r.revenue),
  row(t.money.expenses, r.expenses),
  row(t.money.net, r.net, true),
])}
${table(s.split, [
  `<tr><td>${e(ct.split)}</td><td class="num">${e(ct.splitMode[r.split])}</td></tr>`,
  row(`${ct.companyShare} (${r.pct}%)`, r.companyShare),
  row(ct.distributable, r.distributable),
  ...(r.deficit > 0 ? [row(s.shortfall, r.deficit)] : []),
])}
${table(s.treasury, [row(s.monthStart, r.treasuryStart), row(s.change, r.treasuryEnd - r.treasuryStart), row(s.monthEnd, r.treasuryEnd, true)])}
${table(s.account, [row(s.monthStart, r.opening), ...r.lines.map((l) => row(t.enums.ledgerKind[l.kind], l.amount)), row(s.monthEnd, r.closing, true)])}
<div class="note">${e(s.balanceHint)}</div>
<div class="foot">${e(fmt(s.foot, { date: formatDate(r.end, lang) }))}</div>`;

  const title = `${s.title} ${m} ${me.name}`;
  return { html: documentPage({ lang, title, biz, body }), filename: `${title}.pdf` };
}
