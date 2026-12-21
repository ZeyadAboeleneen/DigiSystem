"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import type { FormState } from "@/components/smart-form";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseDay, toDay } from "@/lib/format";
import { getDict, LANG_COOKIE } from "@/lib/i18n";
import { markRenewed, setNextDue, undoRenewed } from "@/lib/renewals";
import {
  assetSchema,
  clientSchema,
  engagementSchema,
  renewalSchema,
  serverSchema,
  toFieldErrors,
} from "@/lib/schemas";
import { buildSearchText } from "@/lib/text";

// Every mutation: session check → same validation as the form → write → redirect.
// Failed saves return the typed values so nothing the user entered is lost.

type Values = Record<string, string>;

async function validate<S extends z.ZodType>(schema: S, data: FormData) {
  await requirePartner();
  const values = Object.fromEntries([...data.entries()].map(([k, v]) => [k, String(v)])) as Values;
  const parsed = schema.safeParse(values);
  if (parsed.success) return { ok: true as const, data: parsed.data as z.infer<S>, values };
  const t = await getDict();
  return { ok: false as const, state: { errors: toFieldErrors(parsed.error, t.errors), values } satisfies FormState };
}

async function failed(values: Values, key = "generic"): Promise<FormState> {
  const t = await getDict();
  return { errors: { _form: (t.errors as Record<string, string>)[key] ?? t.errors.generic }, values };
}

const optDate = (v: string | null) => (v ? parseDay(v) : null);

// ───────── clients ─────────

export async function saveClient(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(clientSchema, data);
  if (!v.ok) return v.state;
  const me = await requirePartner();
  const d = v.data;
  const fields = {
    name: d.name,
    company: d.company,
    phone: d.phone,
    email: d.email,
    firstWorkAt: optDate(d.firstWorkAt),
    notes: d.notes,
    searchText: buildSearchText(d.name, d.company, d.phone, d.email),
  };

  let clientId = id;
  try {
    if (id) {
      await db.client.update({ where: { id }, data: { ...fields, status: d.status } });
    } else {
      clientId = (await db.client.create({ data: { ...fields, createdBy: me.id } })).id;
    }
  } catch {
    return failed(v.values);
  }
  revalidatePath("/clients");
  redirect(`/clients/${clientId}`);
}

/** Archive or restore in one tap; the page shows an undo right after (no confirm dialog). */
export async function setClientArchived(id: string, archived: boolean) {
  await requirePartner();
  await db.client.update({ where: { id }, data: { status: archived ? "archived" : "active" } });
  revalidatePath("/clients");
  redirect(`/clients/${id}?done=${archived ? "archived" : "restored"}`);
}

// ───────── engagements ─────────

export async function saveEngagement(
  clientId: string,
  id: string | null,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const v = await validate(engagementSchema, data);
  if (!v.ok) return v.state;
  const me = await requirePartner();
  const d = v.data;
  const fields = {
    type: d.type,
    title: d.title,
    size: d.size,
    price: d.price,
    currency: d.currency,
    status: d.status,
    deliveredAt: optDate(d.deliveredAt),
    occurredOn: parseDay(d.occurredOn),
    scopeNotes: d.scopeNotes,
  };
  try {
    if (id) await db.engagement.update({ where: { id }, data: fields });
    else {
      await db.engagement.create({ data: { ...fields, clientId, createdBy: me.id } });
      // First job sets the client's "since" date when it was left empty.
      await db.client.updateMany({ where: { id: clientId, firstWorkAt: null }, data: { firstWorkAt: fields.occurredOn } });
    }
  } catch {
    return failed(v.values);
  }
  redirect(`/clients/${clientId}?tab=work`);
}

// ───────── assets ─────────

export async function saveAsset(clientId: string, id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(assetSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  const fields = {
    kind: d.kind,
    name: d.name,
    url: d.url,
    engagementId: d.engagementId,
    serverId: d.serverId,
    provider: d.provider,
    status: d.status,
    occurredOn: parseDay(d.occurredOn),
    notes: d.notes,
  };
  try {
    if (id) await db.asset.update({ where: { id }, data: fields });
    else await db.asset.create({ data: { ...fields, clientId } });
  } catch {
    return failed(v.values);
  }
  if (d.serverId) revalidatePath(`/settings/servers/${d.serverId}`);
  redirect(`/clients/${clientId}?tab=assets`);
}

// ───────── servers ─────────

export async function saveServer(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(serverSchema, data);
  if (!v.ok) return v.state;
  let serverId = id;
  try {
    if (id) await db.server.update({ where: { id }, data: v.data });
    else serverId = (await db.server.create({ data: v.data })).id;
  } catch {
    return failed(v.values);
  }
  revalidatePath("/settings/servers");
  redirect(`/settings/servers/${serverId}`);
}

// ───────── renewals ─────────

export async function saveRenewal(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(renewalSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;

  // An asset implies its client; keep them consistent.
  let clientId = d.clientId;
  if (d.assetId) {
    const asset = await db.asset.findUnique({ where: { id: d.assetId } });
    if (!asset) return failed(v.values, "not_found");
    clientId = asset.clientId;
  }

  const fields = {
    name: d.name,
    vendor: d.vendor,
    clientId,
    assetId: d.assetId,
    serverId: d.serverId,
    renewedBy: d.renewedBy,
    costAmount: d.costAmount,
    costCurrency: d.costCurrency,
    clientPrice: d.clientPrice,
    clientCurrency: d.clientCurrency,
    cycle: d.cycle,
    occurredOn: parseDay(d.occurredOn),
    notes: d.notes,
  };

  let renewalId = id;
  try {
    if (id) {
      await db.renewal.update({ where: { id }, data: fields });
      await setNextDue(id, d.nextDueAt);
    } else {
      const due = parseDay(d.nextDueAt);
      renewalId = (
        await db.renewal.create({
          data: { ...fields, cycles: { create: { periodStart: due, dueAt: due } } },
        })
      ).id;
    }
  } catch {
    return failed(v.values);
  }
  revalidatePath("/");
  revalidatePath("/renewals");
  redirect(`/renewals/${renewalId}`);
}

export async function renewNow(id: string, back: string) {
  await requirePartner();
  const result = await markRenewed(id);
  revalidatePath("/");
  revalidatePath("/renewals");
  const next = result ? toDay(result.next.dueAt) : "";
  redirect(`${back}${back.includes("?") ? "&" : "?"}renewed=${id}&next=${next}`);
}

export async function undoRenew(id: string, back: string) {
  await requirePartner();
  await undoRenewed(id);
  revalidatePath("/");
  revalidatePath("/renewals");
  redirect(back);
}

export async function setRenewalActive(id: string, active: boolean) {
  await requirePartner();
  await db.renewal.update({ where: { id }, data: { active } });
  revalidatePath("/");
  revalidatePath("/renewals");
  redirect(`/renewals/${id}`);
}

// ───────── settings ─────────

export async function setLanguage(lang: "en" | "ar") {
  await requirePartner();
  (await cookies()).set(LANG_COOKIE, lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 5,
    sameSite: "lax",
    httpOnly: false,
  });
  revalidatePath("/", "layout");
}
