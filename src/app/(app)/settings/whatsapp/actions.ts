"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/smart-form";
import { db } from "@/lib/db";
import { failed, validate } from "@/lib/form";
import { audit } from "@/lib/money";
import { WHATSAPP_KINDS, whatsappSchema } from "@/lib/schemas";
import { defaultText, WHATSAPP_KEY } from "@/lib/whatsapp";

/** An empty message goes back to the app's own wording, and an unchanged one keeps following it. */
export async function saveWhatsapp(_prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(whatsappSchema, data);
  if (!v.ok) return v.state;
  const own = new Set(WHATSAPP_KINDS.flatMap((k) => [defaultText(k, "ar"), defaultText(k, "en")]));
  const value = Object.fromEntries(Object.entries(v.data).filter((x): x is [string, string] => !!x[1] && !own.has(x[1])));
  try {
    const before = await db.setting.findUnique({ where: { key: WHATSAPP_KEY } });
    await db.setting.upsert({ where: { key: WHATSAPP_KEY }, update: { value }, create: { key: WHATSAPP_KEY, value } });
    await audit(v.me.id, "set", "setting", WHATSAPP_KEY, before?.value, value);
  } catch {
    return failed(v.values);
  }
  revalidatePath("/", "layout");
  redirect("/settings");
}
