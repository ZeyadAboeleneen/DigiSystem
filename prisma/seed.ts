// Seed (spec §14): partners with weights 1:1:1, treasury 10%, business details, settings.
// Idempotent — safe to run again. Partner emails come from the PARTNERS env var, never the repo.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DIGISPACE_TEMPLATE } from "../src/lib/contract-template-digispace";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

// Weights and treasury % apply from the first month of recorded data (Dec 2025).
const START = new Date("2025-12-01");

const SETTINGS: Record<string, unknown> = {
  base_currency: "EGP",
  business: {
    name: "ديچيتيفا للحلول البرمجية",
    name_en: "Digitiva",
    address: "طلخا – الدقهلية",
    phone: "01042430040",
    email: "digitivaa@gmail.com",
    site: "digitivaa.com",
  },
  renewal_alert_days: 30,
  overdue_grace_days: 14,
  invoice_prefix: "DGV",
  // keys; the app translates them (enums.expenseCategory)
  expense_categories: ["servers", "domains", "subscriptions", "ads", "salaries", "printing", "equipment", "other"],
};

function parsePartners(raw: string | undefined) {
  if (!raw) throw new Error("PARTNERS is not set (format: Name:email,Name:email,Name:email)");
  return raw.split(",").map((pair) => {
    const [name, email] = pair.split(":").map((s) => s.trim());
    if (!name || !email) throw new Error(`Bad PARTNERS entry: "${pair}"`);
    return { name, email: email.toLowerCase() };
  });
}

async function main() {
  for (const { name, email } of parsePartners(process.env.PARTNERS)) {
    // PARTNERS only creates people. Emails are changed in the app, and this runs on every deploy: looking up by
    // email alone would add a fourth partner (and a fourth share) after a change.
    const partner =
      (await db.partner.findFirst({ where: { OR: [{ email }, { name }] } })) ??
      (await db.partner.create({ data: { name, email, activeFrom: START } }));
    const hasWeight = await db.partnerWeight.findFirst({ where: { partnerId: partner.id } });
    if (!hasWeight) {
      await db.partnerWeight.create({ data: { partnerId: partner.id, weight: 1, effectiveFrom: START } });
    }
  }

  await db.treasuryPct.upsert({
    where: { effectiveFrom: START },
    update: {},
    create: { pct: 10, effectiveFrom: START },
  });

  for (const [key, value] of Object.entries(SETTINGS)) {
    await db.setting.upsert({ where: { key }, update: {}, create: { key, value: value as object } });
  }

  // The first contract template (spec §4.12), only when there are none yet.
  if ((await db.contractTemplate.count()) === 0) await db.contractTemplate.create({ data: DIGISPACE_TEMPLATE });

  const count = await db.partner.count();
  console.log(`seeded: ${count} partners, treasury 10%, ${Object.keys(SETTINGS).length} settings`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
