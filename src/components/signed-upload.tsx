"use client";

import { useActionState } from "react";
import { Upload } from "lucide-react";
import type { FormState } from "@/components/smart-form";

// Upload the signed copy of a contract: a scanned PDF or a phone photo.
export function SignedUpload({
  action,
  today,
  labels,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  today: string;
  labels: { signedAt: string; file: string; fileHint: string; submit: string; saving: string };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const err = (k: string) => state.errors?.[k];
  const control = "w-full rounded-2xl border border-line bg-surface-2 px-4 text-base text-paper focus:border-blue-tint focus:outline-none";
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div>
        <label htmlFor="s-date" className="mb-1.5 block text-sm font-semibold">
          {labels.signedAt}
        </label>
        <input id="s-date" name="signedAt" type="date" defaultValue={state.values?.signedAt ?? today} max={today} className={`${control} h-12`} />
        {err("signedAt") && <p role="alert" className="mt-1.5 text-sm text-danger">{err("signedAt")}</p>}
      </div>
      <div>
        <label htmlFor="s-file" className="mb-1.5 block text-sm font-semibold">
          {labels.file}
        </label>
        <p className="mb-1.5 text-xs text-muted">{labels.fileHint}</p>
        <input
          id="s-file"
          name="file"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
          className="block w-full text-sm text-muted file:me-3 file:h-11 file:rounded-full file:border-0 file:bg-surface-2 file:px-4 file:font-semibold file:text-paper"
        />
        {err("file") && <p role="alert" className="mt-1.5 text-sm text-danger">{err("file")}</p>}
      </div>
      {err("_form") && <p role="alert" className="text-sm text-danger">{err("_form")}</p>}
      <button type="submit" disabled={pending} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-green text-sm font-bold text-navy disabled:opacity-60">
        <Upload size={16} aria-hidden />
        {pending ? labels.saving : labels.submit}
      </button>
    </form>
  );
}
