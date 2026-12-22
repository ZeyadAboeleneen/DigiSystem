import "server-only";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { db } from "@/lib/db";
import { fmt, formatDate, formatMoney, type Lang } from "@/lib/format";
import { normalizeNumber, WHATSAPP_KINDS } from "@/lib/schemas";

// Ready messages for WhatsApp (spec Phase 6). The app only builds a wa.me link: WhatsApp opens with
// the client's number and the text, and the partner reads it and presses send.

export type WhatsappKind = (typeof WHATSAPP_KINDS)[number];
type Texts = Partial<Record<string, string>>; // "renewal_ar" → the partners' own wording

export const WHATSAPP_KEY = "whatsapp_messages";
export const defaultText = (kind: WhatsappKind, lang: Lang) => (lang === "ar" ? ar : en).whatsapp.defaults[kind];

export async function whatsappTexts(): Promise<Texts> {
  const v = (await db.setting.findUnique({ where: { key: WHATSAPP_KEY } }))?.value;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Texts) : {};
}

/** A typed phone → the international digits wa.me needs, or null when it can't be one number. */
export function whatsappNumber(phone: string | null | undefined) {
  if (!phone) return null;
  const typed = normalizeNumber(phone).trim();
  let d = typed.replace(/\D/g, "");
  if (typed.startsWith("+")) {
    // already international
  } else if (d.startsWith("00")) d = d.slice(2);
  else if (/^01\d{9}$/.test(d)) d = `2${d}`; // Egyptian mobile: 010… → 2010…
  else if (/^1[0125]\d{8}$/.test(d)) d = `20${d}`; // the same, typed without its zero
  else if (d.startsWith("0")) return null; // a local number of an unknown country
  return /^[1-9]\d{9,14}$/.test(d) ? d : null;
}

export async function whatsappLinks(
  kind: WhatsappKind,
  phone: string | null | undefined,
  x: { client: string; item: string; amount: { toString(): string } | number; currency: string; date: Date },
) {
  const number = whatsappNumber(phone);
  if (!number) return null;
  const texts = await whatsappTexts();
  const link = (lang: Lang) => {
    const text = fmt(texts[`${kind}_${lang}`] || defaultText(kind, lang), {
      client: x.client,
      item: x.item,
      amount: formatMoney(x.amount, x.currency, lang),
      date: formatDate(x.date, lang),
    });
    return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  };
  return { ar: link("ar"), en: link("en") };
}
