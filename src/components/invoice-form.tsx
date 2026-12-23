"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { type FormState, isChanged } from "@/components/smart-form";

// The invoice form (spec §4.12): who, what for, dates, and the lines. The lines travel as one
// JSON field; the server re-validates every line and recomputes every total in piasters.

type Opt = { value: string; label: string };
type Line = { description: string; qty: string; unitPrice: string };

export type InvoiceFormLabels = {
  client: string;
  engagement: string;
  cycle: string;
  currency: string;
  issuedAt: string;
  dueAt: string;
  dueHint: string;
  note: string;
  lines: string;
  description: string;
  qty: string;
  unitPrice: string;
  lineTotal: string;
  addLine: string;
  removeLine: string;
  total: string;
  optional: string;
  changed: string;
  cancel: string;
  saving: string;
  submit: string;
};

const control =
  "w-full rounded-2xl border bg-surface-2 px-4 text-base text-paper placeholder:text-muted/50 focus:border-blue-tint focus:outline-none";

const toNumber = (v: string) =>
  Number(
    v
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[٬,\s]/g, "")
      .replace(/٫/g, "."),
  ) || 0;

function Field({
  id,
  label,
  optional,
  optionalLabel,
  changedLabel,
  children,
  error,
}: {
  id: string;
  label: string;
  optional?: boolean;
  optionalLabel: string;
  /** Shown when the value no longer matches the saved one. */
  changedLabel?: string | false;
  children: React.ReactNode;
  error?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold">
        {label}
        {optional && <span className="text-xs font-normal text-muted">({optionalLabel})</span>}
        {changedLabel && <span className="ms-auto text-xs font-semibold text-blue-tint">{changedLabel}</span>}
      </label>
      {children}
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function InvoiceForm({
  action,
  labels,
  clients,
  engagements,
  cycles,
  defaults,
  cancelHref,
  lang,
  edit = false,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  labels: InvoiceFormLabels;
  clients: Opt[];
  engagements: (Opt & { clientId: string; price?: string; currency?: string })[];
  cycles: (Opt & { clientId?: string | null })[];
  defaults: { [key: string]: string | Line[] | undefined; lines?: Line[] };
  cancelHref: string;
  lang: "en" | "ar";
  /** The form changes a saved invoice: mark what no longer matches it (spec §7.2). */
  edit?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = (k: string) => state.values?.[k] ?? (typeof defaults[k] === "string" ? (defaults[k] as string) : "");
  const [clientId, setClientId] = useState(v("clientId"));
  const [currency, setCurrency] = useState(v("currency") || "EGP");
  const [lines, setLines] = useState<Line[]>(() => {
    try {
      if (state.values?.lines) return JSON.parse(state.values.lines);
    } catch {}
    return defaults.lines?.length ? defaults.lines : [{ description: "", qty: "1", unitPrice: "" }];
  });

  const total = useMemo(() => lines.reduce((s, l) => s + Math.round(toNumber(l.qty) * Math.round(toNumber(l.unitPrice) * 100)), 0), [lines]);
  const money = (p: number) =>
    new Intl.NumberFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(p / 100) +
    ` ${currency}`;

  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  // Changed fields, by name. The job and renewal lists restart when the client changes, so their saved choice is gone.
  const saved = (k: string) => (typeof defaults[k] === "string" ? (defaults[k] as string) : "");
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const mark = (name: string, value: string) => {
    if (!edit || !(name in defaults) || name === "lines") return;
    setChanged((c) => ({
      ...c,
      [name]: isChanged("text", value, saved(name)),
      ...(name === "clientId" ? { engagementId: value !== saved(name) && !!saved("engagementId"), renewalCycleId: value !== saved(name) && !!saved("renewalCycleId") } : {}),
    }));
  };
  const tag = (k: string) => (k === "currency" ? edit && currency !== saved(k) : changed[k]) && labels.changed;
  const box = (k: string) => `${control} ${tag(k) ? "border-blue-tint" : "border-line"}`;
  const same = (a: Line, b: Line) =>
    a.description.trim() === b.description.trim() && !isChanged("money", a.qty, b.qty) && !isChanged("money", a.unitPrice, b.unitPrice);
  const lineChanged = (l: Line) => edit && !defaults.lines?.some((s) => same(l, s));
  const linesChanged = edit && (lines.length !== defaults.lines?.length || lines.some(lineChanged));
  const err = (k: string) => state.errors?.[k];
  const clientEngagements = engagements.filter((e) => !clientId || e.clientId === clientId);
  // A renewal belongs to one client; keep the one already chosen even if it doesn't match.
  const clientCycles = cycles.filter((c) => !clientId || !c.clientId || c.clientId === clientId || c.value === v("renewalCycleId"));


  return (
    <form
      action={formAction}
      onChange={(e) => {
        const el = e.target as unknown as HTMLInputElement;
        mark(el.name, el.value);
      }}
      className="space-y-5"
      noValidate
    >
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />

      <Field optionalLabel={labels.optional} changedLabel={tag("clientId")} id="i-client" label={labels.client} error={err("clientId")}>
        <select id="i-client" name="clientId" defaultValue={clientId} onChange={(e) => setClientId(e.target.value)} className={`${box("clientId")} h-12`}>
          {clients.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>

      <Field optionalLabel={labels.optional} changedLabel={tag("engagementId")} id="i-eng" label={labels.engagement} optional error={err("engagementId")}>
        <select
          id="i-eng"
          name="engagementId"
          key={clientId}
          defaultValue={v("engagementId")}
          className={`${box("engagementId")} h-12`}
          onChange={(e) => {
            const eng = engagements.find((x) => x.value === e.target.value);
            if (eng?.currency) setCurrency(eng.currency);
            // A first line from the job, when the lines are still empty.
            if (eng && lines.length === 1 && !lines[0].description && !lines[0].unitPrice) {
              setLines([{ description: eng.label, qty: "1", unitPrice: eng.price ?? "" }]);
            }
          }}
        >
          <option value="">—</option>
          {clientEngagements.map((e) => (
            <option key={e.value} value={e.value}>
              {e.label}
            </option>
          ))}
        </select>
      </Field>

      {clientCycles.length > 0 && (
        <Field optionalLabel={labels.optional} changedLabel={tag("renewalCycleId")} id="i-cycle" label={labels.cycle} optional error={err("renewalCycleId")}>
          <select id="i-cycle" name="renewalCycleId" key={clientId} defaultValue={v("renewalCycleId")} className={`${box("renewalCycleId")} h-12`}>
            <option value="">—</option>
            {clientCycles.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Field optionalLabel={labels.optional} changedLabel={tag("currency")} id="i-cur" label={labels.currency}>
          <select id="i-cur" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={`${box("currency")} h-12 px-3`}>
            <option value="EGP">EGP</option>
            <option value="USD">USD</option>
          </select>
        </Field>
        <Field optionalLabel={labels.optional} changedLabel={tag("issuedAt")} id="i-issued" label={labels.issuedAt} error={err("issuedAt")}>
          <input id="i-issued" name="issuedAt" type="date" defaultValue={v("issuedAt")} className={`${box("issuedAt")} h-12 px-3`} />
        </Field>
        <Field optionalLabel={labels.optional} changedLabel={tag("dueAt")} id="i-due" label={labels.dueAt} error={err("dueAt")}>
          <input id="i-due" name="dueAt" type="date" defaultValue={v("dueAt")} className={`${box("dueAt")} h-12 px-3`} />
        </Field>
      </div>
      <p className="-mt-3 text-xs text-muted">{labels.dueHint}</p>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">
          {labels.lines}
          {linesChanged && <span className="ms-2 text-xs font-semibold text-blue-tint">{labels.changed}</span>}
        </legend>
        {lines.map((l, i) => (
          <div key={i} className={`space-y-2 rounded-2xl border bg-surface p-3 ${lineChanged(l) ? "border-blue-tint" : "border-line"}`}>
            <input
              aria-label={labels.description}
              placeholder={labels.description}
              value={l.description}
              onChange={(e) => set(i, { description: e.target.value })}
              dir="auto"
              className={`${control} border-line h-11`}
            />
            <div className="grid grid-cols-[5rem_1fr_auto] items-center gap-2">
              <input
                aria-label={labels.qty}
                placeholder={labels.qty}
                inputMode="decimal"
                value={l.qty}
                onChange={(e) => set(i, { qty: e.target.value })}
                className={`${control} border-line h-11 px-3`}
              />
              <input
                aria-label={labels.unitPrice}
                placeholder={labels.unitPrice}
                inputMode="decimal"
                value={l.unitPrice}
                onChange={(e) => set(i, { unitPrice: e.target.value })}
                className={`${control} border-line h-11 px-3`}
              />
              <button
                type="button"
                onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls))}
                disabled={lines.length === 1}
                className="flex h-11 items-center gap-1 rounded-full px-3 text-xs font-semibold text-muted disabled:opacity-40"
              >
                <Trash2 size={15} aria-hidden />
                {labels.removeLine}
              </button>
            </div>
            <p className="text-end text-xs text-muted">
              {labels.lineTotal}: {money(Math.round(toNumber(l.qty) * Math.round(toNumber(l.unitPrice) * 100)))}
            </p>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setLines((ls) => [...ls, { description: "", qty: "1", unitPrice: "" }])}
          className="flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold"
        >
          <Plus size={16} aria-hidden />
          {labels.addLine}
        </button>
        {err("lines") && (
          <p role="alert" className="text-sm text-danger">
            {err("lines")}
          </p>
        )}
      </fieldset>

      <div className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
        <span className="text-sm font-semibold text-muted">{labels.total}</span>
        <span className="text-lg font-bold">{money(total)}</span>
      </div>

      <Field optionalLabel={labels.optional} changedLabel={tag("note")} id="i-note" label={labels.note} optional>
        <textarea id="i-note" name="note" rows={3} defaultValue={v("note")} dir="auto" className={`${box("note")} py-3`} />
      </Field>

      {err("_form") && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {err("_form")}
        </p>
      )}

      <div className="sticky bottom-above-nav flex gap-3 bg-navy/90 py-3 backdrop-blur">
        <button type="submit" disabled={pending} className="h-12 flex-1 rounded-2xl bg-green text-[15px] font-bold text-navy disabled:opacity-60">
          {pending ? labels.saving : labels.submit}
        </button>
        <Link href={cancelHref} className="flex h-12 items-center rounded-2xl border border-line px-5 text-sm font-semibold text-muted">
          {labels.cancel}
        </Link>
      </div>
    </form>
  );
}
