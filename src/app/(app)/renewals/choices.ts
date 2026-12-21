import "server-only";
import { db } from "@/lib/db";

/** Select options for the renewal form: clients, assets (with their client), servers. */
export async function renewalChoices() {
  const [clients, assets, servers] = await Promise.all([
    db.client.findMany({ where: { status: { not: "archived" } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.asset.findMany({ orderBy: { name: "asc" }, include: { client: { select: { name: true } } } }),
    db.server.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return {
    clients: clients.map((c) => ({ value: c.id, label: c.name })),
    assets: assets.map((a) => ({ value: a.id, label: `${a.name} — ${a.client.name}` })),
    servers: servers.map((s) => ({ value: s.id, label: s.name })),
  };
}
