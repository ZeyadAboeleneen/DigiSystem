"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requestLoginCode, verifyLoginCode } from "@/lib/auth";

export type LoginState = {
  step: "email" | "code";
  email: string;
  error?: string;
};

const emailSchema = z.email({ error: "اكتب إيميل صحيح، زي name@gmail.com" });
const codeSchema = z.string().regex(/^\d{6}$/, { error: "الكود 6 أرقام" });

export async function sendCode(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = emailSchema.safeParse(String(form.get("email") ?? "").trim());
  if (!parsed.success) {
    return { step: "email", email: String(form.get("email") ?? ""), error: parsed.error.issues[0].message };
  }
  const result = await requestLoginCode(parsed.data);
  if (!result.ok) {
    return { step: "email", email: parsed.data, error: "طلبت أكواد كتير. استنى ربع ساعة وجرّب تاني." };
  }
  return { step: "code", email: parsed.data };
}

export async function checkCode(prev: LoginState, form: FormData): Promise<LoginState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  const parsed = codeSchema.safeParse(code);
  if (!parsed.success) return { ...prev, step: "code", error: parsed.error.issues[0].message };

  const result = await verifyLoginCode(prev.email, parsed.data);
  if (!result.ok) {
    const error =
      result.reason === "expired"
        ? "الكود انتهى. اطلب كود جديد."
        : result.reason === "too_many"
          ? "محاولات كتير غلط. اطلب كود جديد."
          : "الكود مش صح.";
    return { ...prev, step: "code", error };
  }
  redirect("/");
}
