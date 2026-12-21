import { receiptHtml } from "@/lib/documents";
import { servePdf } from "@/lib/pdf-route";

export async function GET(request: Request, ctx: RouteContext<"/api/pdf/receipt/[id]">) {
  const { id } = await ctx.params;
  return servePdf(request, (lang) => receiptHtml(id, lang));
}
