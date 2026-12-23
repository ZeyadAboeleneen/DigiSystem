"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { type FormState, isChanged } from "@/components/smart-form";

// The company's own details, printed on invoices, receipts and contracts (spec §7).
// Extra lines (tax number, a second phone…) travel as one JSON field; the server re-checks them.

type Extra = { label: string; value: string };
type Field = { name: string; label: string; optional?: boolean; ltr?: boolean; inputMode?: "tel" | "email" | "url" };
type Labels = Record<"optional" | "changed" | "save" | "saving" | "cancel" | "extra" | "extraHint" | "extraLabel" | "extraValue" | "add" | "remove", string>;

const MAX_EXTRA = 10;
const control =
  "h-12 w-full rounded-2xl border bg-surface-2 px-4 text-base text-paper placeholder:text-muted/50 focus:border-blue-tint focus:outline-none";

export function BusinessForm({
  action,
  fields,
  defaults,
  labels,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  fields: Field[];
  defaults: { [key: string]: string | Extra[] | undefined; extra?: Extra[] };
  labels: Labels;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const nextId = useRef(defaults.extra?.length ?? 0);
  const [extra, setExtra] = useState(() => (defaults.extra ?? []).map((x, id) => ({ ...x, id })));
  // What no longer matches the saved details is marked (spec §7.2).
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const saved = defaults.extra ?? [];
  const extraChanged = (x: Extra) => !saved.some((s) => s.label === x.label && s.value === x.value);
  const tag = <span className="ms-auto text-xs font-semibold text-blue-tint">{labels.changed}</span>;
  const set = (id: number, patch: Partial<Extra>) => setExtra((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <input type="hidden" name="extra" value={JSON.stringify(extra.map(({ label, value }) => ({ label, value })))} />
      {fields.map((f) => {
        const error = state.errors?.[f.name];
        return (
          <div key={f.name}>
            <label htmlFor={`b-${f.name}`} className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold">
              {f.label}
              {f.optional && <span className="text-xs font-normal text-muted">({labels.optional})</span>}
              {changed[f.name] && tag}
            </label>
            <input
              id={`b-${f.name}`}
              name={f.name}
              dir={f.ltr ? "ltr" : undefined}
              inputMode={f.inputMode}
              defaultValue={state.values?.[f.name] ?? (defaults[f.name] as string | undefined) ?? ""}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `b-${f.name}-err` : undefined}
              onChange={(e) => {
                const now = isChanged("text", e.target.value, (defaults[f.name] as string | undefined) ?? "");
                setChanged((c) => ({ ...c, [f.name]: now }));
              }}
              className={`${control} ${changed[f.name] ? "border-blue-tint" : "border-line"}`}
            />
            {error && <p id={`b-${f.name}-err`} role="alert" className="mt-1.5 text-sm text-danger">{error}</p>}
          </div>
        );
      })}

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">
          {labels.extra} {(extra.length !== saved.length || extra.some(extraChanged)) && tag}
        </legend>
        <p className="text-xs text-muted">{labels.extraHint}</p>
        {extra.map((x) => (
          <div key={x.id} className="flex items-center gap-2">
            <input aria-label={labels.extraLabel} placeholder={labels.extraLabel} value={x.label} onChange={(e) => set(x.id, { label: e.target.value })} className={`${control} ${extraChanged(x) ? "border-blue-tint" : "border-line"}`} />
            <input aria-label={labels.extraValue} placeholder={labels.extraValue} value={x.value} onChange={(e) => set(x.id, { value: e.target.value })} className={`${control} ${extraChanged(x) ? "border-blue-tint" : "border-line"}`} />
            <button type="button" aria-label={labels.remove} onClick={() => setExtra((xs) => xs.filter((y) => y.id !== x.id))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-line text-danger">
              <Trash2 size={18} aria-hidden />
            </button>
          </div>
        ))}
        {state.errors?.extra && <p role="alert" className="text-sm text-danger">{state.errors.extra}</p>}
        {extra.length < MAX_EXTRA && (
          <button type="button" onClick={() => setExtra((xs) => [...xs, { id: nextId.current++, label: "", value: "" }])} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm font-semibold">
            <Plus size={16} aria-hidden />
            {labels.add}
          </button>
        )}
      </fieldset>

      {state.errors?._form && <p role="alert" className="text-sm text-danger">{state.errors._form}</p>}
      <button type="submit" disabled={pending} className="h-12 w-full rounded-2xl bg-blue text-[15px] font-bold text-white disabled:opacity-60">
        {pending ? labels.saving : labels.save}
      </button>
      <Link href="/settings" className="flex h-12 items-center justify-center text-sm font-semibold text-muted">
        {labels.cancel}
      </Link>
    </form>
  );
}
