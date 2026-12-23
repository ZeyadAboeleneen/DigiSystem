import "server-only";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { db } from "@/lib/db";
import { formatDate, formatMoney, type Lang, valueDir } from "@/lib/format";
import { invoicePaid } from "@/lib/invoices";
import { latestFx, pi } from "@/lib/money";
import { embeddedFonts, escapeHtml as e, logoDataUrl } from "@/lib/pdf";

// The printable documents: invoices, receipts and the page wrapper contracts use too.
// Light paper, navy text, Digitiva blue for accents (spec §7.1: documents are light).

export type Business = { name?: string; name_en?: string; address?: string; phone?: string; email?: string; site?: string; extra?: { label: string; value: string }[] };

export async function business(): Promise<Business> {
  const s = await db.setting.findUnique({ where: { key: "business" } });
  return (s?.value ?? {}) as Business;
}

const dict = (lang: Lang) => (lang === "ar" ? ar : en);

/** Wraps a document body in a full HTML page with the brand fonts and the letterhead. */
export function documentPage(opts: { lang: Lang; title: string; biz: Business; body: string; letterhead?: boolean }) {
  const { lang, title, biz, body, letterhead = true } = opts;
  const dir = lang === "ar" ? "rtl" : "ltr";
  const name = lang === "ar" ? biz.name : (biz.name_en ?? biz.name);
  const logo = logoDataUrl();
  const part = (v: string) => `<span dir="${valueDir(v)}">${e(v)}</span>`;
  const contact = [
    ...[biz.address, biz.phone, biz.email, biz.site].filter((v): v is string => !!v).map(part),
    ...(biz.extra ?? []).map((x) => `<bdi>${e(x.label)}: ${part(x.value)}</bdi>`),
  ].join(" · ");
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<title>${e(title)}</title>
<style>
${embeddedFonts()}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:${lang === "ar" ? "'Cairo','Poppins'" : "'Poppins','Cairo'"},sans-serif;color:#0D1426;font-size:11pt;line-height:1.6;background:#fff}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding-bottom:14px;border-bottom:3px solid #156FAC;margin-bottom:22px}
.head img{height:46px}
.biz{font-size:8.5pt;color:#4a5468;text-align:end}
.biz b{display:block;font-size:10.5pt;color:#0D1426}
h1{font-size:20pt;margin:0 0 2px;color:#156FAC;letter-spacing:.2px}
.muted{color:#5b6477}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin:16px 0 22px;font-size:10pt}
.meta div span{display:block;color:#5b6477;font-size:8.5pt}
table{width:100%;border-collapse:collapse;margin-top:6px}
th{background:#EEF4FA;color:#0D1426;font-weight:700;font-size:9pt;text-align:start;padding:8px 10px}
td{padding:9px 10px;border-bottom:1px solid #E3E8EF;vertical-align:top}
.num{text-align:end;white-space:nowrap;font-variant-numeric:tabular-nums}
.totals{margin-top:14px;margin-inline-start:auto;width:58%}
.totals div{display:flex;justify-content:space-between;padding:5px 10px}
.totals .grand{background:#0D1426;color:#FBFBFB;border-radius:6px;font-weight:700;font-size:12pt;padding:9px 10px}
.stamp{display:inline-block;border:2px solid #1BA556;color:#1BA556;border-radius:6px;padding:2px 12px;font-weight:700;font-size:10pt}
.stamp.void{border-color:#C0392B;color:#C0392B}
.note{margin-top:20px;font-size:9.5pt;color:#4a5468;white-space:pre-line}
.foot{margin-top:34px;padding-top:10px;border-top:1px solid #E3E8EF;font-size:8pt;color:#7a8396;text-align:center}
.box{border:1px solid #E3E8EF;border-radius:8px;padding:14px 16px}
.big{font-size:22pt;font-weight:700;color:#1BA556}
.contract{font-size:11pt;line-height:1.9}
.contract h1,.contract h2,.contract h3{color:#156FAC}
.contract h2{font-size:13pt;margin:18px 0 6px}
.contract p{margin:0 0 8px}
.contract .center{text-align:center}
.contract h1.center{color:#0D1426}
.contract .pill{display:inline-block;background:#EEF4FA;color:#156FAC;border-radius:99px;padding:0 14px;font-size:10pt;font-weight:400}
.contract .fill{font-weight:700}
/* Left empty: a clear place to write by hand. */
.contract .fill:empty{display:inline-block;width:170px;height:23px;margin:2px 3px;vertical-align:middle;background:#FFF8E1;border:1px solid #E0C36A;border-bottom:2px solid #0D1426;border-radius:4px 4px 0 0}
.contract .fill.wide:empty{width:98%}
.contract ol{margin:0 0 8px;padding-inline-start:22px}
.contract li::marker{color:#156FAC;font-weight:700}
.contract h2{break-after:avoid}
.contract h2 i{display:inline-flex;align-items:center;justify-content:center;width:23px;height:25px;margin-inline-end:8px;background:#156FAC;color:#fff;font-style:normal;font-size:9.5pt;line-height:1;clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
.contract h2 i.dot{background:#1BA556}
.contract th{background:#0D1426;color:#fff;font-weight:400;font-size:10pt}
.contract td{padding:5px 10px}
.contract td b{color:#156FAC}
.contract small{color:#5b6477}
.contract tr,.contract li,.contract .parties>div{break-inside:avoid}
.contract .parties{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:8px 0 12px}
.contract .parties>div{border:1px solid #E3E8EF;border-top:3px solid #156FAC;border-radius:8px;padding:8px 14px}
.contract .parties>.second{border-top-color:#1BA556}
.contract .parties h3{margin:0 0 4px;font-size:12pt;display:flex;justify-content:space-between;align-items:center}
.contract .parties .second h3{color:#1BA556}
.contract .signatures{break-inside:avoid;margin-top:18px}
.contract .signatures h3{justify-content:flex-start;gap:6px}
.contract .signatures .fill:empty{width:220px;height:30px}
/* <div class="compact"> in a template: a long contract on fewer pages. */
body:has(.compact) .head{padding-bottom:8px;margin-bottom:8px}
body:has(.compact) .head img{height:38px}
.contract .compact{font-size:9.5pt;line-height:1.54}
.contract .compact p,.contract .compact ol{margin-bottom:3px}
.contract .compact h1{font-size:17pt;line-height:1.4}
.contract .compact h2{font-size:10.8pt;color:#0D1426;margin:5px 0 0}
.contract .compact h2 i{width:19px;height:21px;font-size:8pt}
.contract .compact h3{font-size:10.8pt;margin-bottom:0}
.contract .compact .pill{font-size:8.8pt}
.contract .compact table{margin:3px 0 5px}
.contract .compact th,.contract .compact td{padding:2px 10px}
.contract .compact .parties{margin:5px 0 6px}
.contract .compact .parties>div{padding:5px 12px}
.contract .compact .signatures p{margin:6px 0}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px}
.sign div{border-top:1px solid #0D1426;padding-top:6px;font-size:10pt}
</style>
</head>
<body>
${
  letterhead
    ? `<div class="head">${logo ? `<img src="${logo}" alt="Digitiva">` : `<b>${e(name)}</b>`}<div class="biz"><b>${e(name)}</b>${contact}</div></div>`
    : ""
}
${body}
</body>
</html>`;
}

// ───────── invoices ─────────

export async function invoiceHtml(id: string, lang: Lang) {
  const t = dict(lang).invoices;
  const [inv, biz, fx] = await Promise.all([
    db.invoice.findUnique({
      where: { id },
      include: {
        client: true,
        lines: { orderBy: { createdAt: "asc" } },
        payments: { where: { deletedAt: null }, select: { amount: true, currency: true, amountEgp: true } },
      },
    }).catch(() => null),
    business(),
    latestFx(),
  ]);
  if (!inv) return null;
  const m = (p: number) => formatMoney(p / 100, inv.currency, lang);
  const paid = invoicePaid(inv, inv.payments, fx?.rate ?? null);
  const total = pi(inv.total);
  const left = Math.max(0, total - paid);

  const rows = inv.lines
    .map(
      (l) => `<tr><td dir="auto">${e(l.description)}</td><td class="num">${e(Number(l.qty.toString()))}</td><td class="num">${m(pi(l.unitPrice))}</td><td class="num">${m(pi(l.total))}</td></tr>`,
    )
    .join("");

  const stamp =
    inv.status === "void" ? `<span class="stamp void">${e(t.status.void)}</span>` : left === 0 && total > 0 ? `<span class="stamp">${e(t.status.paid)}</span>` : "";

  const body = `
<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px">
  <div><h1>${e(t.docTitle)}</h1><div class="muted" dir="ltr" style="text-align:start">${e(inv.number)}</div></div>
  <div>${stamp}</div>
</div>
<div class="meta">
  <div><span>${e(t.billTo)}</span><b dir="auto">${e(inv.client.name)}</b>${inv.client.company ? `<br><span dir="auto" style="display:inline;color:inherit">${e(inv.client.company)}</span>` : ""}${inv.client.phone ? `<br><span dir="ltr" style="display:inline;color:inherit">${e(inv.client.phone)}</span>` : ""}</div>
  <div><span>${e(t.fields.issuedAt)}</span>${e(formatDate(inv.issuedAt, lang))}<span style="margin-top:6px">${e(t.fields.dueAt)}</span>${e(formatDate(inv.dueAt, lang))}</div>
</div>
<table>
  <thead><tr><th>${e(t.line.description)}</th><th class="num">${e(t.line.qty)}</th><th class="num">${e(t.line.unitPrice)}</th><th class="num">${e(t.line.total)}</th></tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="totals">
  <div class="grand"><span>${e(t.total)}</span><span>${m(total)}</span></div>
  ${paid > 0 ? `<div><span>${e(t.paid)}</span><span>${m(Math.min(paid, total))}</span></div><div><b>${e(t.balanceDue)}</b><b>${m(left)}</b></div>` : ""}
</div>
${inv.note ? `<div class="note" dir="auto">${e(inv.note)}</div>` : ""}
<div class="foot">${e(t.thanks)}</div>`;

  return { html: documentPage({ lang, title: inv.number, biz, body }), filename: `${inv.number}.pdf` };
}

// ───────── receipts (one per payment) ─────────

/** RCT-YYYYMMDD-xxxx: the date plus the start of the payment's id, so it is stable and unique enough to quote. */
export const receiptNumber = (p: { id: string; receivedAt: Date }) =>
  `RCT-${p.receivedAt.toISOString().slice(0, 10).replace(/-/g, "")}-${p.id.slice(0, 4).toUpperCase()}`;

export async function receiptHtml(paymentId: string, lang: Lang) {
  const t = dict(lang).receipts;
  const [p, biz] = await Promise.all([
    db.payment.findUnique({
      where: { id: paymentId },
      include: {
        client: true,
        engagement: { select: { title: true } },
        invoice: { select: { number: true } },
        renewalCycle: { include: { renewal: { select: { name: true } } } },
      },
    }).catch(() => null),
    business(),
  ]);
  if (!p || p.deletedAt) return null;
  const number = receiptNumber(p);
  const forWhat = [p.engagement?.title, p.renewalCycle?.renewal.name, p.invoice ? `${dict(lang).invoices.docTitle} ${p.invoice.number}` : null]
    .filter(Boolean)
    .map((x) => `<span dir="auto">${e(x)}</span>`)
    .join(" · ");

  const body = `
<h1>${e(t.docTitle)}</h1>
<div class="muted" dir="ltr" style="text-align:start">${e(number)}</div>
<div class="box" style="margin-top:20px">
  <div class="muted">${e(t.received)}</div>
  <div class="big">${formatMoney(p.amount, p.currency, lang)}</div>
  ${p.currency === "USD" ? `<div class="muted">${e(formatMoney(p.amountEgp, "EGP", lang))}</div>` : ""}
</div>
<div class="meta">
  <div><span>${e(t.from)}</span><b dir="auto">${e(p.client.name)}</b></div>
  <div><span>${e(t.date)}</span>${e(formatDate(p.receivedAt, lang))}</div>
  ${forWhat ? `<div><span>${e(t.forWhat)}</span>${forWhat}</div>` : ""}
  ${p.methodNote ? `<div><span>${e(t.method)}</span><span dir="auto" style="display:inline;color:inherit">${e(p.methodNote)}</span></div>` : ""}
</div>
<div class="foot">${e(t.thanks)}</div>`;

  return { html: documentPage({ lang, title: number, biz, body }), filename: `${number}.pdf` };
}
