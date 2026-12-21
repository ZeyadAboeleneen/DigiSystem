// Forgiving search (spec §4.1): one normalized form for Arabic and English text,
// so "احمد", "أحمد" and "اَحمد" match, as do "مكه"/"مكة" and "علي"/"على".

const TASHKEEL = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;
const ARABIC_DIGITS = /[\u0660-\u0669]/g;
const PERSIAN_DIGITS = /[\u06F0-\u06F9]/g;

export function normalizeSearch(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKC")
    .replace(TASHKEEL, "")
    .replace(TATWEEL, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[ڤ]/g, "ف")
    .replace(/[چ]/g, "ج")
    .replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(PERSIAN_DIGITS, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\p{L}\p{N}@.+]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Search tokens for a query: every token must appear somewhere in search_text. */
export function searchTokens(query: string) {
  return normalizeSearch(query).split(" ").filter(Boolean).slice(0, 6);
}

export function buildSearchText(...parts: (string | null | undefined)[]) {
  return normalizeSearch(parts.filter(Boolean).join(" "));
}
