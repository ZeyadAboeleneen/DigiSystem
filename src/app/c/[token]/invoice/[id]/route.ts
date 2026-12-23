import { ownsInvoice, resolveLink } from "@/lib/client-link";
import { clientLang, closedPage, htmlResponse } from "@/lib/client-page";
import { invoiceHtml } from "@/lib/documents";
import { chromiumPath, pdfResponse, renderPdf } from "@/lib/pdf";

// Making a PDF starts a browser page on the server, so one link can't ask for them endlessly.
const LIMIT = 10;
const WINDOW_MS = 10 * 60 * 1000;
const recent = new Map<string, number[]>();

function allowed(linkId: string) {
  const now = Date.now();
  const times = (recent.get(linkId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (times.length >= LIMIT) return false;
  recent.set(linkId, [...times, now]);
  return true;
}

export async function GET(request: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  const lang = clientLang(request);
  const link = await resolveLink(token);
  if (!link || !(await ownsInvoice(link.clientId, id))) return htmlResponse(closedPage(lang), 404);
  if (!allowed(link.id)) return new Response("Too many downloads. Try again in a few minutes.", { status: 429, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  const doc = await invoiceHtml(id, lang);
  if (!doc) return htmlResponse(closedPage(lang), 404);
  // Without a browser on the server the invoice opens as a page that prints to PDF.
  if (!chromiumPath()) return htmlResponse(doc.html);
  try {
    const pdf = pdfResponse(await renderPdf(doc.html), doc.filename, false);
    pdf.headers.set("Referrer-Policy", "no-referrer");
    return pdf;
  } catch (err) {
    console.error("client invoice pdf failed", err);
    return htmlResponse(doc.html);
  }
}
