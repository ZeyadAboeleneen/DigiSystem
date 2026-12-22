"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/smart-form";
import { requirePartner } from "@/lib/auth";
import { CATEGORIES_KEY, type Category, categoryName, parseCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { failed, fieldError, validate } from "@/lib/form";
import { audit } from "@/lib/money";
import { categorySchema } from "@/lib/schemas";
import { normalizeSearch } from "@/lib/text";

type Change = { list: Category[] } | { error: string };

/** Reads, changes and writes the list under a lock, so two partners editing at once don't undo each other. */
async function change(partnerId: string, edit: (list: Category[]) => Change) {
  const result = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CATEGORIES_KEY}))`;
    const before = (await tx.setting.findUnique({ where: { key: CATEGORIES_KEY } }))?.value;
    const out = edit(parseCategories(before));
    if ("error" in out) return out;
    await tx.setting.upsert({ where: { key: CATEGORIES_KEY }, update: { value: out.list }, create: { key: CATEGORIES_KEY, value: out.list } });
    return { before, after: out.list };
  });
  if ("error" in result) return result.error;
  await audit(partnerId, "set", "setting", CATEGORIES_KEY, result.before, result.after);
  revalidatePath("/", "layout");
  return null;
}

export async function saveCategory(key: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(categorySchema, data);
  if (!v.ok) return v.state;
  const names = { ...(v.data.en && { en: v.data.en }), ...(v.data.ar && { ar: v.data.ar }) };
  const next: Category = { key: key ?? `c_${randomBytes(5).toString("hex")}`, ...names };
  let error: string | null;
  try {
    error = await change(v.me.id, (list) => {
      const current = list.find((c) => c.key === key);
      if (key && !current) return { error: "not_found" };
      // Two categories that read the same in either language can't be told apart on the expense form.
      const same = (["en", "ar"] as const).some((l) =>
        list.some((c) => c.key !== key && normalizeSearch(categoryName(c, l)) === normalizeSearch(categoryName(next, l))),
      );
      if (same) return { error: "category_taken" };
      return { list: current ? list.map((c) => (c === current ? { ...next, ...(c.hidden && { hidden: true }) } : c)) : [...list, next] };
    });
  } catch {
    return failed(v.values);
  }
  if (error === "category_taken") return fieldError(v.values, v.data.en ? "en" : "ar", error);
  if (error) return failed(v.values, error);
  redirect("/settings/categories");
}

export async function setCategoryHidden(key: string, hidden: boolean) {
  const me = await requirePartner();
  const error = await change(me.id, (list) => {
    const out = list.map((c) => (c.key === key ? { ...c, hidden } : c));
    return out.some((c) => !c.hidden) ? { list: out } : { error: "last" };
  });
  redirect(`/settings/categories${error ? `?error=${error}` : ""}`);
}
