import "server-only";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import type { clientView } from "@/lib/client-link";
import { business } from "@/lib/documents";
import { fmt, formatDate, formatMoney, type Lang } from "@/lib/format";
import { embeddedFonts, escapeHtml as e } from "@/lib/pdf";

// The page a client opens. Plain HTML with no script at all: it holds only what it shows, it can't call
// the app, and the policy below stops the browser from running or loading anything else.

const HEADERS = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

/** ?lang= wins, then the phone's own language; English otherwise. */
export function clientLang(request: Request): Lang {
  const q = new URL(request.url).searchParams.get("lang");
  if (q === "ar" || q === "en") return q;
  return /^\s*ar\b/i.test(request.headers.get("accept-language") ?? "") ? "ar" : "en";
}

export const htmlResponse = (html: string, status = 200) =>
  new Response(html, { status, headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8" } });

function page(lang: Lang, title: string, body: string) {
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0d1426">
<title>${e(title)}</title>
<style>
${embeddedFonts()}
*{box-sizing:border-box;margin:0}
body{background:#0d1426;color:#fbfbfb;font-family:'Poppins','Cairo',system-ui,sans-serif;font-size:15px;line-height:1.6;-webkit-text-size-adjust:100%}
main{max-width:32rem;margin:0 auto;padding:max(20px,env(safe-area-inset-top)) 16px max(32px,env(safe-area-inset-bottom))}
a{color:#7cc4f0}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px}
header img{width:112px;height:auto;display:block}
header a{padding:10px 14px;border:1px solid #2a3550;border-radius:99px;text-decoration:none;font-size:13px;font-weight:600;line-height:1.4}
h1{font-size:20px;line-height:1.4}
html[dir=rtl] h1{text-align:right}
h2{font-size:15px;margin-bottom:4px}
.muted{color:#a4aec4;font-size:13px}
.card{background:#162036;border:1px solid #2a3550;border-radius:20px;padding:16px;margin-top:14px}
.hero{background:linear-gradient(135deg,#156fac88,#162036 55%,#1ba55655)}
.hero b{display:block;font-size:26px;line-height:1.35;margin-top:2px}
li{list-style:none;padding:12px 0;border-top:1px solid #2a3550}
ul{padding:0}
li:first-child{border-top:0}
li:last-child{padding-bottom:0}
.row{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
.row>:first-child{min-width:0;overflow-wrap:anywhere}
.row>:last-child{white-space:nowrap;font-weight:700;text-align:end}
.due{color:#f5b94a}
.ok{color:#5fd391}
.pdf{display:inline-block;margin-top:6px;padding:8px 14px;border:1px solid #2a3550;border-radius:99px;text-decoration:none;font-size:13px;font-weight:600}
footer{margin-top:24px;text-align:center}
footer a{display:inline-block;padding:8px}
</style>
</head>
<body><main>${body}</main></body>
</html>`;
}

const head = (lang: Lang) => {
  const other = lang === "ar" ? "en" : "ar";
  return `<header><img src="/brand/logo-on-dark.webp" alt="Digitiva" width="480" height="158"><a href="?lang=${other}" lang="${other}">${other === "ar" ? "العربية" : "English"}</a></header>`;
};

/** The same answer for a wrong, expired or switched-off link, so it never says which. */
export function closedPage(lang: Lang) {
  const t = (lang === "ar" ? ar : en).clientPage;
  return page(lang, "Digitiva", `${head(lang)}<div class="card"><h1>${e(t.closedTitle)}</h1><p class="muted">${e(t.closedBody)}</p></div>`);
}

export async function openPage(token: string, v: NonNullable<Awaited<ReturnType<typeof clientView>>>, expiresAt: Date, lang: Lang) {
  const t = (lang === "ar" ? ar : en).clientPage;
  const per = (lang === "ar" ? ar : en).renewals.sub.every;
  const biz = await business();
  const m = (p: number, c: string) => `<bdi>${e(formatMoney(p / 100, c, lang))}</bdi>`;
  const d = (x: Date) => e(formatDate(x, lang));
  const list = (title: string, rows: string[], empty: string) =>
    `<section class="card"><h2>${e(title)}</h2>${rows.length ? `<ul>${rows.join("")}</ul>` : `<p class="muted">${e(empty)}</p>`}</section>`;
  const owed = (["EGP", "USD"] as const).filter((c) => v.left[c] > 0);

  return page(
    lang,
    `${v.name} · Digitiva`,
    `${head(lang)}
<h1 dir="auto">${e(v.name)}</h1>
<section class="card hero"><span class="muted">${e(t.left)}</span><b>${owed.length ? owed.map((c) => m(v.left[c], c)).join(" + ") : e(t.allPaid)}</b></section>
${list(
  t.invoices,
  v.invoices.map(
    (i) => `<li><div class="row"><b dir="ltr">${e(i.number)}</b><span>${m(i.total, i.currency)}</span></div>
<div class="row muted"><span>${e(fmt(t.issued, { date: formatDate(i.issuedAt, lang) }))}</span><span class="${i.left > 0 ? "due" : "ok"}">${i.left > 0 ? `${e(t.leftShort)} ${m(i.left, i.currency)}` : e(t.paid)}</span></div>
${i.left > 0 ? `<div class="muted">${e(fmt(t.due, { date: formatDate(i.dueAt, lang) }))}${i.paid > 0 ? ` · ${e(t.paid)} ${m(i.paid, i.currency)}` : ""}</div>` : ""}
<a class="pdf" href="/c/${e(token)}/invoice/${e(i.id)}?lang=${lang}">${e(t.pdf)}</a></li>`,
  ),
  t.noInvoices,
)}
${list(
  t.renewals,
  v.renewals.map(
    (r) => `<li><div class="row"><b dir="auto">${e(r.name)}</b><span>${r.byClient || r.price === 0 ? "" : `${m(r.price, r.currency)} <small class="muted">${e(per[r.every])}</small>`}</span></div>
<div class="row muted"><span>${d(r.dueAt)}</span><span class="ok">${r.paid ? e(t.paid) : r.byClient ? `<span class="muted">${e(t.byClient)}</span>` : ""}</span></div></li>`,
  ),
  t.noRenewals,
)}
${list(
  t.payments,
  v.payments.map((p) => `<li><div class="row"><span>${d(p.receivedAt)}</span><span class="ok">${m(p.amount, p.currency)}</span></div></li>`),
  t.noPayments,
)}
<footer class="muted"><p>${e(t.questions)}</p>${biz.phone ? `<a dir="ltr" href="tel:${e(biz.phone.replace(/[^\d+]/g, ""))}">${e(biz.phone)}</a>` : ""}${biz.email ? `<a dir="ltr" href="mailto:${e(biz.email)}">${e(biz.email)}</a>` : ""}<p>${e(fmt(t.validUntil, { date: formatDate(expiresAt, lang) }))}</p></footer>`,
  );
}
