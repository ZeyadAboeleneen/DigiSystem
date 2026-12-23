import { normalizeNumber } from "@/lib/schemas";

// What a contract works out by itself (spec §4.12), so a price or a period is typed once and
// every mention of it in the text agrees: amounts in words, what is left to pay, and the
// wording of the subscription period.

const ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUNDREDS = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
type Noun = { one: string; two: string; few: string; many: string; of: string };
const THOUSAND: Noun = { one: "ألف", two: "ألفان", few: "آلاف", many: "ألفًا", of: "ألف" };
const MILLION: Noun = { one: "مليون", two: "مليونان", few: "ملايين", many: "مليونًا", of: "مليون" };
const POUND: Noun = { one: "جنيه واحد", two: "جنيهان", few: "جنيهات", many: "جنيهًا", of: "جنيه" };
const PIASTER: Noun = { one: "قرش واحد", two: "قرشان", few: "قروش", many: "قرشًا", of: "قرش" };

function below1000(n: number) {
  const r = n % 100;
  const rest = r < 20 ? ONES[r] : [ONES[r % 10], TENS[Math.floor(r / 10)]].filter(Boolean).join(" و");
  return [HUNDREDS[Math.floor(n / 100)], rest].filter(Boolean).join(" و");
}

/** "مائتان" loses its ن right before what it counts: "مائتا جنيه". */
const joined = (words: string) => words.replace(/مائتان$/, "مائتا");

/** "ثلاثة آلاف", "خمسة عشر ألفًا", "مائة ألف". */
function counted(n: number, noun: Noun) {
  if (n === 1) return noun.one;
  if (n === 2) return noun.two;
  const r = n % 100;
  return `${joined(below1000(n))} ${r >= 3 && r <= 10 ? noun.few : r >= 11 ? noun.many : noun.of}`;
}

function amount(n: number, noun: Noun) {
  if (n < 1000) return counted(n, noun);
  const [m, k, u] = [Math.floor(n / 1e6), Math.floor(n / 1000) % 1000, n % 1000];
  const words = [m && counted(m, MILLION), k && counted(k, THOUSAND), u && below1000(u)].filter(Boolean).join(" و");
  if (u) {
    const r = u % 100;
    return `${joined(words)} ${r >= 3 && r <= 10 ? noun.few : r >= 11 ? noun.many : noun.of}`;
  }
  // Right before the noun: "ألفا جنيه", "خمسة عشر ألف جنيه".
  return `${words.replace(/(ألف|مليون)ان$/, "$1ا").replace(/(ألف|مليون)ًا$/, "$1")} ${noun.of}`;
}

/** 350000 piasters → "ثلاثة آلاف وخمسمائة جنيه". */
export function poundsInWords(piasters: number) {
  const [p, q] = [Math.floor(piasters / 100), piasters % 100];
  return [p && amount(p, POUND), q && amount(q, PIASTER)].filter(Boolean).join(" و") || "صفر جنيه";
}

export const PERIODS = ["monthly", "two_months", "quarterly", "half_yearly", "yearly"] as const;
type Period = (typeof PERIODS)[number];

/** The wording of each period, used as {{period_first}}, {{period_kind}} and so on. */
const PERIOD_WORDS: Record<Period, Record<string, string>> = {
  monthly: { first: "الشهر الأول", kind: "الشهري", per: "شهريًا", next: "الشهر الثاني", each: "شهر اشتراك جديد", length: "شهر واحد" },
  two_months: { first: "أول شهرين", kind: "الدوري", per: "كل شهرين", next: "الشهر الثالث", each: "فترة اشتراك جديدة", length: "شهران" },
  quarterly: { first: "أول ثلاثة أشهر", kind: "ربع السنوي", per: "كل ثلاثة أشهر", next: "الشهر الرابع", each: "فترة اشتراك جديدة", length: "ثلاثة أشهر" },
  half_yearly: { first: "أول ستة أشهر", kind: "نصف السنوي", per: "كل ستة أشهر", next: "الشهر السابع", each: "فترة اشتراك جديدة", length: "ستة أشهر" },
  yearly: { first: "السنة الأولى", kind: "السنوي", per: "سنويًا", next: "السنة الثانية", each: "سنة اشتراك جديدة", length: "سنة واحدة" },
};

/** The field a computed blank is worked out from; null when it needs no field of its own. */
export function sourceOf(key: string): string | null {
  if (key === "price_left") return null;
  if (key.startsWith("period_")) return "period";
  if (key.startsWith("price_") && key.endsWith("_words")) return sourceOf(key.slice(0, -"_words".length));
  return key;
}

export const isAmount = (key: string) => key.startsWith("price_") && !key.endsWith("_words");

const toPiasters = (v: string) => Math.round(Number(normalizeNumber(v)) * 100);
const show = (piasters: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: piasters % 100 ? 2 : 0 }).format(piasters / 100);

/** Typed values → everything the text needs. Errors are keyed by field, as t.errors keys. */
export function completeValues(typed: Record<string, string>): { values: Record<string, string>; errors: Record<string, string> } {
  const values = { ...typed };
  const errors: Record<string, string> = {};
  const money: Record<string, number> = {};
  for (const [key, v] of Object.entries(typed)) {
    if (!isAmount(key)) continue;
    const n = v ? normalizeNumber(v) : "0";
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(n)) errors[key] = "invalid_amount";
    else money[key] = toPiasters(n);
  }
  if ("price_total" in money && "price_paid" in money) {
    if (typed.price_total && money.price_paid > money.price_total) errors.price_paid = "paid_over_total";
    else money.price_left = money.price_total - money.price_paid;
  }
  for (const [key, p] of Object.entries(money)) {
    values[key] = show(p);
    values[`${key}_words`] = poundsInWords(p);
  }
  if ("period" in typed) {
    const words = PERIOD_WORDS[typed.period as Period];
    if (!words) errors.period = "invalid_choice";
    else for (const [k, w] of Object.entries(words)) values[`period_${k}`] = w;
  }
  return { values, errors };
}
