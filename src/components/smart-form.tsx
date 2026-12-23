"use client";

import Link from "next/link";
import { Fragment, type ReactNode, useActionState, useState } from "react";

// One form component for every create/edit screen (spec §7.2):
// optional fields are marked, format hints come first, fields validate inline on blur,
// the server re-validates with the same rules, and typed values survive a failed save.

export type FormState = { errors?: Record<string, string>; values?: Record<string, string> };

export type FieldDef = {
  name: string;
  label: string;
  type: "text" | "email" | "tel" | "url" | "textarea" | "select" | "date" | "money" | "rate" | "hidden";
  options?: { value: string; label: string }[];
  optional?: boolean;
  hint?: string;
  placeholder?: string;
  defaultValue?: string;
  ltr?: boolean;
  /** Fixes the direction of text that is always in one language. */
  dir?: "rtl" | "ltr";
  /** Show this field only when another field has (or lacks) a value. */
  showWhen?: { field: string; is?: string; not?: string };
  /** Two fields with half: true sit side by side. */
  half?: boolean;
  /** Height of a textarea, in lines. */
  rows?: number;
};

/**
 * Server-rendered notes shown under one field, picked by the current values of watched selects
 * (like past prices for the chosen type and size). items is keyed by the watched values joined with "|".
 */
export type FormInsight = { after: string; watch: string[]; items: Record<string, ReactNode> };

export type FormLabels = {
  optional: string;
  changed: string;
  cancel: string;
  saving: string;
  errors: Record<string, string>;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const RATE = /^\d{1,6}(\.\d{1,4})?$/;

function normalizeNumber(v: string) {
  return v
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[٬,\s]/g, "")
    .replace(/٫/g, ".");
}

function checkField(f: FieldDef, value: string): string | null {
  const v = value.trim();
  if (!v) return f.optional || f.type === "select" ? null : "required";
  if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "invalid_email";
  if (f.type === "money" && !MONEY.test(normalizeNumber(v))) return "invalid_amount";
  if (f.type === "rate" && !RATE.test(normalizeNumber(v))) return "invalid_rate";
  if (f.type === "date" && !DAY.test(v)) return "invalid_date";
  if (f.type === "url" && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(v)) return "invalid_url";
  return null;
}

/** Whether a typed value differs from the saved one. "3,000" and "3000.00" are the same amount. */
export function isChanged(type: FieldDef["type"], value: string, saved: string) {
  const [a, b] = [value, saved].map((v) => v.replace(/\r\n/g, "\n").trim());
  if (type !== "money" && type !== "rate") return a !== b;
  const [x, y] = [a, b].map(normalizeNumber);
  return x !== y && (!x || !y || Number(x) !== Number(y));
}

const control =
  "w-full rounded-2xl border bg-surface-2 px-4 text-base text-paper placeholder:text-muted/50 focus:outline-none transition-colors";

export function SmartForm({
  action,
  fields,
  submitLabel,
  labels,
  cancelHref,
  insight,
  edit = false,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  fields: FieldDef[];
  submitLabel: string;
  labels: FormLabels;
  cancelHref?: string;
  insight?: FormInsight;
  /** The form changes a saved row: mark each field whose value no longer matches the saved one (spec §7.2). */
  edit?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [watched, setWatched] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? ""])),
  );

  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const mark = (f: FieldDef, value: string) => {
    if (!edit) return;
    const now = isChanged(f.type, value, f.defaultValue ?? "");
    setChanged((c) => (Boolean(c[f.name]) === now ? c : { ...c, [f.name]: now }));
  };

  const valueOf = (f: FieldDef) => state.values?.[f.name] ?? f.defaultValue ?? "";
  const visible = (f: FieldDef) => {
    if (!f.showWhen) return true;
    const current = watched[f.showWhen.field] ?? "";
    if (f.showWhen.is !== undefined) return current === f.showWhen.is;
    if (f.showWhen.not !== undefined) return current !== f.showWhen.not;
    return true;
  };

  const onBlur = (f: FieldDef, value: string) => {
    const key = checkField(f, value);
    setClientErrors((e) => {
      const next = { ...e };
      if (key) next[f.name] = labels.errors[key] ?? key;
      else delete next[f.name];
      return next;
    });
  };

  const shown = fields.filter((f) => f.type !== "hidden" && visible(f));
  const hidden = fields.filter((f) => f.type === "hidden");
  // An error on a field that isn't on screen (hidden or not shown) must still be seen.
  const onScreen = new Set(shown.map((f) => f.name));
  const formError =
    state.errors?._form ??
    Object.entries(state.errors ?? {}).find(([k]) => k !== "_form" && !onScreen.has(k))?.[1];

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {hidden.map((f) => (
        <input key={f.name} type="hidden" name={f.name} value={f.defaultValue ?? ""} />
      ))}
      <div className="grid grid-cols-2 gap-x-3 gap-y-5">
        {shown.map((f) => {
          const id = `f-${f.name}`;
          const error = clientErrors[f.name] ?? state.errors?.[f.name];
          const describedBy = [f.hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(" ") || undefined;
          const border = error ? "border-danger" : changed[f.name] ? "border-blue-tint" : "border-line focus:border-blue-tint";
          const common = {
            id,
            name: f.name,
            defaultValue: valueOf(f),
            "aria-invalid": Boolean(error),
            "aria-describedby": describedBy,
            dir: f.ltr ? ("ltr" as const) : f.dir,
          };

          const note = insight?.after === f.name ? insight.items[insight.watch.map((w) => watched[w] ?? "").join("|")] : null;

          return (
            <Fragment key={`${f.name}-${valueOf(f)}`}>
            <div className={f.half ? "col-span-1" : "col-span-2"}>
              <label htmlFor={id} className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold">
                {f.label}
                {f.optional && <span className="text-xs font-normal text-muted">({labels.optional})</span>}
                {changed[f.name] && <span className="ms-auto text-xs font-semibold text-blue-tint">{labels.changed}</span>}
              </label>
              {f.hint && (
                <p id={`${id}-hint`} className="mb-1.5 text-xs text-muted">
                  {f.hint}
                </p>
              )}

              {f.type === "select" ? (
                <select
                  {...common}
                  className={`${control} ${border} h-12 appearance-none`}
                  onChange={(e) => {
                    const { value } = e.target;
                    setWatched((w) => ({ ...w, [f.name]: value }));
                    mark(f, value);
                  }}
                >
                  {f.optional && <option value="">—</option>}
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  {...common}
                  rows={f.rows ?? 3}
                  placeholder={f.placeholder}
                  className={`${control} ${border} py-3`}
                  onChange={(e) => mark(f, e.target.value)}
                  onBlur={(e) => onBlur(f, e.target.value)}
                />
              ) : (
                <input
                  {...common}
                  type={f.type === "money" || f.type === "rate" ? "text" : f.type}
                  inputMode={f.type === "money" || f.type === "rate" ? "decimal" : f.type === "tel" ? "tel" : undefined}
                  placeholder={f.placeholder}
                  className={`${control} ${border} h-12 ${f.ltr || f.type === "money" || f.type === "rate" ? "text-start" : ""}`}
                  onChange={(e) => mark(f, e.target.value)}
                  onBlur={(e) => onBlur(f, e.target.value)}
                />
              )}

              {error && (
                <p id={`${id}-err`} role="alert" className="mt-1.5 text-sm text-danger">
                  {error}
                </p>
              )}
            </div>
            {note && <div className="col-span-2" aria-live="polite">{note}</div>}
            </Fragment>
          );
        })}
      </div>

      {formError && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {formError}
        </p>
      )}

      <div className="sticky bottom-above-nav flex gap-3 bg-navy/90 py-3 backdrop-blur">
        <button
          type="submit"
          disabled={pending}
          className="h-12 flex-1 rounded-2xl bg-green text-[15px] font-bold text-navy transition active:scale-[0.98] disabled:opacity-60"
        >
          {pending ? labels.saving : submitLabel}
        </button>
        {cancelHref && (
          <Link
            href={cancelHref}
            className="flex h-12 items-center rounded-2xl border border-line px-5 text-sm font-semibold text-muted"
          >
            {labels.cancel}
          </Link>
        )}
      </div>
    </form>
  );
}
