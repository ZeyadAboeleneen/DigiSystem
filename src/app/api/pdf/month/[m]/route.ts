import { partnerReportHtml } from "@/lib/partner-report";
import { servePdf } from "@/lib/pdf-route";

// The signed-in partner's own report. There is no partner in the address, so nobody can ask for another's.
export async function GET(request: Request, ctx: { params: Promise<{ m: string }> }) {
  const { m } = await ctx.params;
  return servePdf(request, (lang, me) => partnerReportHtml(m, me, lang));
}
