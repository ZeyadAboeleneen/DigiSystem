"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { confirmEmailChange, requestEmailChange, requirePartner } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { audit } from "@/lib/money";

export type EmailState = { step: "email" | "code"; email: string; error?: string };

/** One form, two steps: the new address, then the code that was sent to it. Only ever the signed-in partner's own email. */
export async function changeEmail(prev: EmailState, form: FormData): Promise<EmailState> {
  const me = await requirePartner();
  const t = await getDict();

  if (prev.step === "email") {
    const raw = String(form.get("email") ?? "").trim();
    const parsed = z.email().safeParse(raw);
    if (!parsed.success) return { step: "email", email: raw, error: t.auth.errEmail };
    const sent = await requestEmailChange(me, parsed.data);
    if (sent.ok) return { step: "code", email: parsed.data };
    const error = { taken: t.settings.emailTaken, mail_failed: t.auth.errMail, rate_limited: t.auth.errRate }[sent.reason];
    return { step: "email", email: raw, error };
  }

  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ...prev, error: t.auth.errCodeFormat };
  const done = await confirmEmailChange(me, prev.email, code);
  if (!done.ok) {
    const error = {
      expired: t.auth.errExpired, too_many: t.auth.errTooMany, invalid: t.auth.errInvalid, taken: t.settings.emailTaken,
    }[done.reason];
    return { ...prev, error };
  }
  await audit(me.id, "update", "partner_email", me.id, { email: me.email }, { email: done.email });
  revalidatePath("/settings");
  redirect("/settings");
}
