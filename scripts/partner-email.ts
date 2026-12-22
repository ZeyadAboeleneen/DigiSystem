// Changes a partner's sign-in email from the machine that runs the app, for when they can't get into the old one.
// (Each partner changes their own in Settings → Sign-in email.)
//
//   npm run partner:email                          list the partners
//   npm run partner:email -- Rawan new@gmail.com   change one
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const [name, raw] = process.argv.slice(2);
  if (name) {
    const email = z.email().parse(raw?.trim().toLowerCase());
    const found = await db.partner.findMany({ where: { name: { equals: name, mode: "insensitive" } } });
    if (found.length !== 1) throw new Error(`no single partner called "${name}"`);
    const [p] = found;
    await db.$transaction([
      db.partner.update({ where: { id: p.id }, data: { email } }), // unique: refuses an address another partner uses
      db.auditLog.create({ data: { partnerId: p.id, action: "update", entityType: "partner_email", entityId: p.id, before: { email: p.email }, after: { email, via: "script" } } }),
    ]);
  }
  for (const p of await db.partner.findMany({ orderBy: { name: "asc" } })) console.log(`${p.name}: ${p.email}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
