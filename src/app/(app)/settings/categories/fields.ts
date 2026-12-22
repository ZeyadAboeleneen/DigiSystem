import "server-only";
import type { FieldDef } from "@/components/smart-form";
import type { Dict } from "@/i18n/en";

export function categoryFields(t: Dict, rec?: { en: string; ar: string }): FieldDef[] {
  const f = t.categories.fields;
  return [
    { name: "ar", label: f.ar, type: "text", optional: true, hint: f.hint, defaultValue: rec?.ar ?? "" },
    { name: "en", label: f.en, type: "text", optional: true, ltr: true, defaultValue: rec?.en ?? "" },
  ];
}
