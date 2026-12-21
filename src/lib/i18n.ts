import "server-only";
import { cookies } from "next/headers";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import type { Lang } from "@/lib/format";

export const LANG_COOKIE = "lang";

/** English by default (spec §1); Arabic when chosen on this device. */
export async function getLang(): Promise<Lang> {
  return (await cookies()).get(LANG_COOKIE)?.value === "ar" ? "ar" : "en";
}

export async function getDict() {
  return (await getLang()) === "ar" ? ar : en;
}

export async function getI18n() {
  const lang = await getLang();
  return { lang, t: lang === "ar" ? ar : en, dir: lang === "ar" ? ("rtl" as const) : ("ltr" as const) };
}
