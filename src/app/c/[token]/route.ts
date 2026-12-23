import { clientView, resolveLink } from "@/lib/client-link";
import { clientLang, closedPage, htmlResponse, openPage } from "@/lib/client-page";

// GET /c/<token> on the clients' address: the only page people outside the company can open.
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const lang = clientLang(request);
  const link = await resolveLink(token);
  const view = link && (await clientView(link.clientId));
  if (!link || !view) return htmlResponse(closedPage(lang), 404);
  return htmlResponse(await openPage(token, view, link.expiresAt, lang));
}
