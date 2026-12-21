import { invoiceHtml } from "@/lib/documents";
import { servePdf } from "@/lib/pdf-route";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return servePdf(request, (lang) => invoiceHtml(id, lang));
}
