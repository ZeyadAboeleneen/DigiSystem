import "server-only";
import type { FieldDef } from "@/components/smart-form";
import type { Dict } from "@/i18n/en";

export function templateFormFields(t: Dict, rec?: { name: string; body: string; active: boolean }): FieldDef[] {
  const s = t.templates;
  const fields: FieldDef[] = [
    { name: "name", label: s.fields.name, type: "text", defaultValue: rec?.name ?? "" },
    { name: "body", label: s.fields.body, type: "textarea", rows: 18, hint: s.bodyHint, defaultValue: rec?.body ?? "" },
  ];
  if (rec) {
    fields.push({
      name: "active",
      label: s.fields.active,
      type: "select",
      options: [
        { value: "true", label: s.active },
        { value: "false", label: s.inactive },
      ],
      defaultValue: String(rec.active),
    });
  }
  return fields;
}
