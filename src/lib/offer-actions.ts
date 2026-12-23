"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/smart-form";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { failed, fieldError, validate } from "@/lib/form";
import { fmt, parseDay, todayCairo } from "@/lib/format";
import { getDict } from "@/lib/i18n";
import { audit } from "@/lib/money";
import { createSubscription } from "@/lib/renewals";
import { JOB_STATUS, OFFER_OPEN, offerSchema } from "@/lib/schemas";
import { buildSearchText } from "@/lib/text";

const open = { in: [...OFFER_OPEN] };

function refresh() {
  revalidatePath("/");
  revalidatePath("/clients");
  revalidatePath("/offers");
  revalidatePath("/renewals");
}

export async function saveOffer(id: string | null, _prev: FormState, data: FormData): Promise<FormState> {
  const v = await validate(offerSchema, data);
  if (!v.ok) return v.state;
  const d = v.data;
  if (!id && !d.clientId && !d.clientName) return fieldError(v.values, "clientName", "client_or_name");
  const fields = {
    type: d.type,
    title: d.title,
    size: d.size,
    price: d.price,
    currency: d.currency,
    status: d.status,
    followUpAt: d.followUpAt ? parseDay(d.followUpAt) : null,
    scopeNotes: d.scopeNotes,
    subCycle: d.subCycle,
    subPrice: d.subCycle ? d.subPrice : null,
  };
  let offerId = id;
  try {
    if (id) await db.engagement.update({ where: { id, status: open }, data: fields });
    else {
      offerId = await db.$transaction(async (tx) => {
        let clientId = d.clientId;
        if (!clientId) {
          const name = d.clientName!;
          clientId = (
            await tx.client.create({
              data: { name, phone: d.clientPhone, searchText: buildSearchText(name, d.clientPhone), createdBy: v.me.id },
            })
          ).id;
        }
        return (await tx.engagement.create({ data: { ...fields, clientId, occurredOn: parseDay(todayCairo()), createdBy: v.me.id } })).id;
      });
    }
  } catch {
    return failed(v.values);
  }
  refresh();
  redirect(id ? `/offers/${offerId}?done=saved` : `/offers?done=added`);
}

/** Agreed: the same row becomes a job, sold today at the offered price, and its subscription starts. Nothing is typed again. */
export async function agreeOffer(id: string, data: FormData) {
  const me = await requirePartner();
  const today = parseDay(todayCairo());
  const t = await getDict();
  // A missing or impossible first date falls back to one period from today.
  const typed = String(data.get("subFirstDue") ?? "");
  const firstDue = /^\d{4}-\d{2}-\d{2}$/.test(typed) && !Number.isNaN(Date.parse(typed)) ? parseDay(typed) : null;
  const { e, count } = await db.$transaction(async (tx) => {
    // The status in the filter means a second tap, or another partner's, changes nothing.
    const { count } = await tx.engagement.updateMany({
      where: { id, status: open, OR: [{ price: { gt: 0 } }, { subPrice: { gt: 0 }, subCycle: { not: null } }] },
      data: { status: "in_progress", occurredOn: today, followUpAt: null },
    });
    const e = await tx.engagement.findUnique({ where: { id } });
    if (e && count && e.subCycle && e.subPrice)
      await createSubscription(tx, {
        name: fmt(t.renewals.sub.name, { title: e.title }),
        clientId: e.clientId,
        engagementId: id,
        price: e.subPrice.toString(),
        currency: e.currency,
        cycle: e.subCycle,
        soldOn: today,
        firstDue,
      });
    return { e, count };
  });
  if (!e) redirect("/offers");
  // Already agreed (a second tap): show the job, not the offer that is gone.
  if (!count) redirect((JOB_STATUS as readonly string[]).includes(e.status) ? `/clients/${e.clientId}?tab=work&done=agreed` : `/offers/${id}`);
  await db.client.updateMany({ where: { id: e.clientId, firstWorkAt: null }, data: { firstWorkAt: today } });
  await audit(me.id, "offer_agreed", "engagement", id, undefined, { price: e.price, currency: e.currency, subPrice: e.subPrice, subCycle: e.subCycle });
  refresh();
  redirect(`/clients/${e.clientId}?tab=work&done=agreed`);
}

export async function loseOffer(id: string) {
  const me = await requirePartner();
  const { count } = await db.engagement.updateMany({ where: { id, status: open }, data: { status: "lost", followUpAt: null } });
  if (count) await audit(me.id, "offer_lost", "engagement", id);
  refresh();
  redirect(`/offers/${id}?done=lost`);
}

/** Undo for "lost": back to the step its price says it was on. */
export async function reopenOffer(id: string) {
  const me = await requirePartner();
  const e = await db.engagement.findUnique({ where: { id }, select: { price: true, subPrice: true } });
  if (!e) redirect("/offers");
  const { count } = await db.engagement.updateMany({
    where: { id, status: "lost" },
    data: { status: Number(e.price.toString()) > 0 || e.subPrice ? "offer_sent" : "lead" },
  });
  if (count) await audit(me.id, "offer_reopened", "engagement", id);
  refresh();
  redirect(`/offers/${id}`);
}
