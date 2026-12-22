// Formatting shared by server and client components. No server-only imports here.

export type Lang = "en" | "ar";

/** Fill {placeholders}: fmt("Hi {name}", { name: "Rawan" }). */
export function fmt(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

// Western digits in both languages: money is easier to scan and matches what's typed.
const locale = (lang: Lang) => (lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB");

/** 1500 EGP → "EGP 1,500" / "1,500 ج.م". Decimals only when there are piasters/cents. */
export function formatMoney(amount: number | string | { toString(): string }, currency: string, lang: Lang) {
  const n = Number(amount.toString());
  const hasFraction = Math.round(n * 100) % 100 !== 0;
  const digits = { minimumFractionDigits: hasFraction ? 2 : 0, maximumFractionDigits: 2 };
  // ICU's Arabic "US$" breaks inside RTL text (renders as "$US"), so Arabic writes "20 $".
  if (lang === "ar" && currency === "USD") {
    return `\u200f${new Intl.NumberFormat(locale(lang), digits).format(n)} $`;
  }
  return new Intl.NumberFormat(locale(lang), {
    style: "currency",
    currency,
    currencyDisplay: lang === "ar" ? "symbol" : "code",
    ...digits,
  }).format(n);
}

/** Business dates are stored as DATE (UTC midnight), so format them in UTC. */
export function formatDate(date: Date | string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(typeof date === "string" ? new Date(date) : date);
}

/** The Cairo day of a moment (createdAt, closedAt…). Use formatDate for business dates. */
export function formatMoment(at: Date, lang: Lang) {
  return formatDate(cairoDay(at), lang);
}

/** The Cairo day a moment falls on, as YYYY-MM-DD. */
function cairoDay(at: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(at);
}

/** Today's date in Cairo as YYYY-MM-DD (the business day, not the server's). */
export function todayCairo() {
  return cairoDay(new Date());
}

/** YYYY-MM-DD → Date at UTC midnight, matching Postgres DATE. */
export function parseDay(day: string) {
  return new Date(`${day}T00:00:00.000Z`);
}

/** Date → YYYY-MM-DD (UTC). */
export function toDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Whole days from today (Cairo) to a business date; negative = in the past. */
export function daysFromToday(date: Date) {
  const today = parseDay(todayCairo()).getTime();
  return Math.round((date.getTime() - today) / 86_400_000);
}

/** "2026-12" → "December 2026" / "ديسمبر 2026". */
export function formatMonth(m: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${m}-01T00:00:00.000Z`),
  );
}

/** Direction for a typed value: without Arabic letters it reads left to right, or "123-456" prints as "456-123" inside Arabic text. */
export const valueDir = (v: string) => (/[\u0600-\u06FF]/.test(v) ? "rtl" : "ltr");
