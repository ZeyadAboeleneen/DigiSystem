import "server-only";
import { ar } from "@/i18n/ar";
import { en, type Dict } from "@/i18n/en";
import { db } from "@/lib/db";
import type { Lang } from "@/lib/format";
import { EXPENSE_CATEGORIES } from "@/lib/schemas";

// Expense categories (spec §4.7, Phase 5). They live in one setting, `expense_categories`: a list of
// keys, or of { key, en, ar, hidden } once a partner has touched it. An expense stores the key, so
// renaming or hiding a category never changes an old expense. A category is never deleted.

export type Category = { key: string; en?: string; ar?: string; hidden?: boolean };

export const CATEGORIES_KEY = "expense_categories";

export function parseCategories(value: unknown): Category[] {
  const rows = Array.isArray(value) ? value : [...EXPENSE_CATEGORIES];
  return rows
    .map((r): Category | null => (typeof r === "string" ? { key: r } : r && typeof r.key === "string" ? (r as Category) : null))
    .filter((r): r is Category => !!r);
}

export async function listCategories() {
  return parseCategories((await db.setting.findUnique({ where: { key: CATEGORIES_KEY } }))?.value);
}

/** A category's name: what a partner typed, else the app's own translation, else the other language. */
export function categoryName(c: Category, lang: Lang) {
  const typed = lang === "ar" ? c.ar : c.en;
  const own = (lang === "ar" ? ar : en).enums.expenseCategory[c.key];
  return typed || own || c.en || c.ar || c.key;
}

/** The dictionary with the partners' own category names in place, so every label and note can use it. */
export async function withCategories(t: Dict, lang: Lang): Promise<Dict> {
  const names = Object.fromEntries((await listCategories()).map((c) => [c.key, categoryName(c, lang)]));
  return { ...t, enums: { ...t.enums, expenseCategory: { ...t.enums.expenseCategory, ...names } } };
}
