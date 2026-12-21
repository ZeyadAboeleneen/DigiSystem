import { invoiceHtml } from "@/lib/documents";
import { servePdf } from "@/lib/pdf-route";

export async function GET(request: Request, ctx: RouteContext<"/api/pdf/invoice/[id]">) {
  const { id } = await ctx.params;
  return servePdf(request, (lang) => invoiceHtml(id, lang));
}
