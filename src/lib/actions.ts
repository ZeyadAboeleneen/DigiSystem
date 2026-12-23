"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/smart-form";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmt, parseDay, toDay } from "@/lib/format";
import { failed, fieldError, validate } from "@/lib/form";
import { getDict, LANG_COOKIE } from "@/lib/i18n";
import { createSubscription, markRenewed, setNextDue, undoRenewed } from "@/lib/renewals";
import {
  assetSchema,
  clientSchema,
  engagementSchema,
  JOB_STATUS,
  renewalSchema,
  serverSchema,
} from "@/lib/schemas";
import { buildSearchText } from "@/lib/text";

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
    if (id) await db.engagement.update({ where: { id, status: { in: [...JOB_STATUS] } }, data: fields });
    else {
      const t = await getDict();
      await db.$transaction(async (tx) => {
        const job = await tx.engagement.create({ data: { ...fields, clientId, createdBy: me.id } });
        if (d.subCycle)
          await createSubscription(tx, {
            name: fmt(t.renewals.sub.name, { title: d.title }),
            clientId,
            engagementId: job.id,
            price: d.subPrice!,
            currency: d.currency,
            cycle: d.subCycle,
            soldOn: fields.occurredOn,
            firstDue: optDate(d.subFirstDue),
          });
      });
      // First job sets the client's "since" date when it was left empty.
      await db.client.updateMany({ where: { id: clientId, firstWorkAt: null }, data: { firstWorkAt: fields.occurredOn } });
    }
  } catch {
    return failed(v.values);
  }
  revalidatePath("/");
  revalidatePath("/renewals");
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

  // An asset or a job implies its client; keep them consistent.
  let clientId = d.clientId;
  if (d.assetId) {
    const asset = await db.asset.findUnique({ where: { id: d.assetId } });
    if (!asset) return failed(v.values, "not_found");
    clientId = asset.clientId;
  }
  if (d.engagementId) {
    const job = await db.engagement.findUnique({ where: { id: d.engagementId }, select: { clientId: true } });
    if (!job) return failed(v.values, "not_found");
    if (d.assetId && job.clientId !== clientId) return fieldError(v.values, "engagementId", "other_client");
    clientId = job.clientId;
  }

  const fields = {
    name: d.name,
    vendor: d.vendor,
    clientId,
    assetId: d.assetId,
    engagementId: d.engagementId,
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
