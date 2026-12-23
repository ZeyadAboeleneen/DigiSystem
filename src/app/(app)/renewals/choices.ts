import "server-only";
import { db } from "@/lib/db";
import { engagementOptions } from "@/lib/money-data";

/** Select options for the renewal form: clients, jobs and assets (with their client), servers. `job` is always in the list. */
export async function renewalChoices(job?: string | null) {
  const [clients, jobs, current, assets, servers] = await Promise.all([
    db.client.findMany({ where: { status: { not: "archived" } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    engagementOptions(),
    job ? db.engagement.findUnique({ where: { id: job }, include: { client: { select: { name: true } } } }) : null,
    db.asset.findMany({ orderBy: { name: "asc" }, include: { client: { select: { name: true } } } }),
    db.server.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return {
    clients: clients.map((c) => ({ value: c.id, label: c.name })),
    jobs: current && !jobs.some((j) => j.value === current.id) ? [{ value: current.id, label: `${current.title} — ${current.client.name}` }, ...jobs] : jobs,
    assets: assets.map((a) => ({ value: a.id, label: `${a.name} — ${a.client.name}` })),
    servers: servers.map((s) => ({ value: s.id, label: s.name })),
  };
}
