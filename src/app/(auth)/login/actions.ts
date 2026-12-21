"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requestLoginCode, verifyLoginCode } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

export type LoginState = {
  step: "email" | "code";
  email: string;
  error?: string;
};

export async function sendCode(_prev: LoginState, form: FormData): Promise<LoginState> {
  const t = (await getDict()).auth;
  const raw = String(form.get("email") ?? "").trim();
  const parsed = z.email().safeParse(raw);
  if (!parsed.success) return { step: "email", email: raw, error: t.errEmail };

  const result = await requestLoginCode(parsed.data);
  if (!result.ok) return { step: "email", email: parsed.data, error: result.reason === "mail_failed" ? t.errMail : t.errRate };
  return { step: "code", email: parsed.data };
}

export async function checkCode(prev: LoginState, form: FormData): Promise<LoginState> {
  const t = (await getDict()).auth;
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ...prev, step: "code", error: t.errCodeFormat };

  const result = await verifyLoginCode(prev.email, code);
  if (!result.ok) {
    const error =
      result.reason === "expired" ? t.errExpired : result.reason === "too_many" ? t.errTooMany : t.errInvalid;
    return { ...prev, step: "code", error };
  }
  redirect("/");
}
