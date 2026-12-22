"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/smart-form";
import { db } from "@/lib/db";
import { failed, validate } from "@/lib/form";
import { audit } from "@/lib/money";
import { businessSchema } from "@/lib/schemas";

/** Saves the company's details. Documents read them when they are printed, so the change shows at once. */
export async function saveBusiness(_prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(businessSchema, data);
  if (!v.ok) return v.state;
  // Empty fields are left out, so a cleared detail simply stops being printed.
  const value = Object.fromEntries(Object.entries(v.data).filter(([, x]) => (Array.isArray(x) ? x.length : x)));
  try {
    const before = await db.setting.findUnique({ where: { key: "business" } });
    await db.setting.upsert({ where: { key: "business" }, update: { value }, create: { key: "business", value } });
    await audit(v.me.id, "set", "setting", "business", before?.value, value);
  } catch {
    return failed(v.values);
  }
  revalidatePath("/", "layout");
  redirect("/settings");
}
