import { renderContract } from "@/lib/contracts";
import { db } from "@/lib/db";
import { servePdf } from "@/lib/pdf-route";

// The contract as a PDF, rendered from its frozen text (the stored copy is under /api/files).
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return servePdf(request, async () => {
    const [html, c] = await Promise.all([renderContract(id), db.contract.findUnique({ where: { id }, select: { title: true } }).catch(() => null)]);
    return html && c ? { html, filename: `${c.title || "contract"}.pdf` } : null;
  });
}
