import { readFile } from "node:fs/promises";
import { getCurrentPartner } from "@/lib/auth";
import { CONTENT_TYPES, storagePath } from "@/lib/storage";

// GET /api/files/contracts/<id>.pdf — stored files, for logged-in partners only.
export async function GET(_request: Request, ctx: { params: Promise<{ key: string[] }> }) {
  if (!(await getCurrentPartner())) return new Response("Unauthorized", { status: 401 });
  const key = (await ctx.params).key.join("/");
  let full: string;
  try {
    full = storagePath(key);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  try {
    const bytes = await readFile(full);
    const ext = key.split(".").pop()!.toLowerCase();
    return new Response(bytes, {
      headers: {
        "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        "Content-Disposition": `inline; filename="${key.split("/").pop()}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
