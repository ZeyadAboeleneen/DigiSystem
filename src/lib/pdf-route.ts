import "server-only";
import { getCurrentPartner } from "@/lib/auth";
import type { Lang } from "@/lib/format";
import { getLang } from "@/lib/i18n";
import { chromiumPath, pdfResponse, renderPdf } from "@/lib/pdf";

/** Shared by the PDF routes: session check, language (?lang= or the device's), PDF or a printable page. */
export async function servePdf(
  request: Request,
  build: (lang: Lang, me: { id: string; name: string }) => Promise<{ html: string; filename: string } | null>,
) {
  const me = await getCurrentPartner();
  if (!me) return new Response("Unauthorized", { status: 401 });
  const q = new URL(request.url).searchParams;
  const lang: Lang = q.get("lang") === "ar" ? "ar" : q.get("lang") === "en" ? "en" : await getLang();
  const doc = await build(lang, me);
  if (!doc) return new Response("Not found", { status: 404 });

  // Without a browser on the machine, hand back the page itself: it prints to PDF from the phone.
  if (q.get("format") === "html" || !chromiumPath()) {
    return new Response(doc.html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
  }
  try {
    return pdfResponse(await renderPdf(doc.html), doc.filename, q.get("download") !== "1");
  } catch (err) {
    console.error("pdf render failed", err);
    return new Response(doc.html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
  }
}
