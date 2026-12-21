"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/smart-form";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { fieldError, type Values } from "@/lib/form";
import { audit, isMonthKey, monthRange, treasuryPctOn, weightsFor } from "@/lib/money";
import { getDict } from "@/lib/i18n";
import { firstOpenMonth, shareablePartners } from "@/lib/shares";

// Treasury % and partner weights (spec §4.9, §6.5). A change starts on the first day of a month
// that isn't closed yet, so closed months keep the shares they were closed with.
// Weights are never edited in place: the current row is closed and a new one opened.

const PCT = /^\d{1,3}(\.\d{1,2})?$/;
const norm = (v: string) => v.trim().replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/٫/g, ".");

export async function saveShares(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requirePartner();
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)])) as Values;
  const t = await getDict();
  const errors: Record<string, string> = {};

  const month = values.month ?? "";
  if (!isMonthKey(month)) errors.month = t.errors.invalid_choice;
  const pctRaw = norm(values.treasuryPct ?? "");
  const pct = Number(pctRaw);
  if (!PCT.test(pctRaw) || pct > 100) errors.treasuryPct = t.errors.invalid_pct;

  const partners = await shareablePartners();
  const weights = new Map<string, number>();
  for (const p of partners) {
    const raw = norm(values[`w_${p.id}`] ?? "");
    const w = Number(raw);
    if (!PCT.test(raw) || w > 100) errors[`w_${p.id}`] = t.errors.invalid_pct;
    else weights.set(p.id, w);
  }
  if (Object.keys(errors).length) return { errors, values };
  if (![...weights.values()].some((w) => w > 0)) return fieldError(values, `w_${partners[0]?.id ?? "x"}`, "no_weight");
  if (month < (await firstOpenMonth())) return fieldError(values, "month", "month_locked");

  const { start, end } = monthRange(month);
  const [beforePct, beforeWeights] = await Promise.all([treasuryPctOn(end), weightsFor(month)]);
  const oldWeight = (id: string) => beforeWeights.find((w) => w.id === id)?.weight ?? 0;

  await db.$transaction(async (tx) => {
    if (pct !== beforePct) {
      await tx.treasuryPct.upsert({ where: { effectiveFrom: start }, create: { pct, effectiveFrom: start }, update: { pct } });
    }
    for (const [partnerId, w] of weights) {
      if (w === oldWeight(partnerId)) continue;
      // A row already set for a later month keeps its place: the new row ends where it starts.
      const later = await tx.partnerWeight.findFirst({ where: { partnerId, effectiveFrom: { gt: start } }, orderBy: { effectiveFrom: "asc" } });
      await tx.partnerWeight.updateMany({
        where: { partnerId, effectiveFrom: { lte: start }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: start } }] },
        data: { effectiveTo: start },
      });
      await tx.partnerWeight.create({ data: { partnerId, weight: w, effectiveFrom: start, effectiveTo: later?.effectiveFrom ?? null } });
    }
  });

  await audit(
    me.id,
    "update",
    "shares",
    month,
    { treasuryPct: beforePct, weights: Object.fromEntries(partners.map((p) => [p.name, oldWeight(p.id)])) },
    { treasuryPct: pct, weights: Object.fromEntries(partners.map((p) => [p.name, weights.get(p.id)])) },
  );
  revalidatePath("/money", "layout");
  redirect(`/money/partners/shares?saved=${month}`);
}
