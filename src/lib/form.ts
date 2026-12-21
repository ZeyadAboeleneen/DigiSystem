import "server-only";
import type { z } from "zod";
import type { FormState } from "@/components/smart-form";
import { requirePartner } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { toFieldErrors } from "@/lib/schemas";

// Shared by every server action: session check → same validation as the form.
// Failed saves return the typed values so nothing the user entered is lost.

export type Values = Record<string, string>;

export async function validate<S extends z.ZodType>(schema: S, data: FormData) {
  const me = await requirePartner();
  const values = Object.fromEntries([...data.entries()].map(([k, v]) => [k, String(v)])) as Values;
  const parsed = schema.safeParse(values);
  if (parsed.success) return { ok: true as const, data: parsed.data as z.infer<S>, values, me };
  const t = await getDict();
  return { ok: false as const, state: { errors: toFieldErrors(parsed.error, t.errors), values } satisfies FormState };
}

/** A whole-form error (shown under the fields). */
export async function failed(values: Values, key = "generic"): Promise<FormState> {
  const t = await getDict();
  return { errors: { _form: (t.errors as Record<string, string>)[key] ?? t.errors.generic }, values };
}

/** An error on one field, found after validation (a locked month, a missing rate…). */
export async function fieldError(values: Values, field: string, key: string): Promise<FormState> {
  const t = await getDict();
  return { errors: { [field]: (t.errors as Record<string, string>)[key] ?? t.errors.generic }, values };
}

/** Only same-site paths are allowed as a return address. */
export function safeBack(back: string | undefined | null, fallback: string) {
  return back && back.startsWith("/") && !back.startsWith("//") ? back : fallback;
}
