"use client";

import { useActionState } from "react";
import type { CloseFormState } from "@/lib/money-actions";

type Action = (prev: CloseFormState, data: FormData) => Promise<CloseFormState>;

/** Confirm button for a close; the options travel as hidden fields so the server re-plans the same close. */
export function ConfirmClose({
  action,
  hidden,
  label,
  pendingLabel,
  errors,
  disabled,
}: {
  action: Action;
  hidden: Record<string, string>;
  label: string;
  pendingLabel: string;
  errors: Record<string, string>;
  disabled: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {state.error && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {errors[state.error] ?? errors.generic}
        </p>
      )}
      <button
        type="submit"
        disabled={disabled || pending}
        className="h-12 w-full rounded-2xl bg-green text-[15px] font-bold text-navy transition active:scale-[0.98] disabled:opacity-50"
      >
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}

/** Reopen needs a reason; every row of the close is then reversed by a new row. */
export function ReopenForm({
  action,
  label,
  reasonLabel,
  hint,
  pendingLabel,
  errors,
}: {
  action: Action;
  label: string;
  reasonLabel: string;
  hint: string;
  pendingLabel: string;
  errors: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3">
      <label htmlFor="reason" className="block text-sm font-semibold">
        {reasonLabel}
      </label>
      <p className="text-xs text-muted">{hint}</p>
      <textarea
        id="reason"
        name="reason"
        rows={2}
        aria-invalid={Boolean(state.error)}
        className="w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-base text-paper focus:border-blue-tint focus:outline-none"
      />
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {errors[state.error] ?? errors.generic}
        </p>
      )}
      <button type="submit" disabled={pending} className="h-12 w-full rounded-2xl border border-danger/50 text-sm font-bold text-danger disabled:opacity-50">
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}
