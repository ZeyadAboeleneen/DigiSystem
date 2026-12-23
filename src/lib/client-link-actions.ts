"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { hashToken, requirePartner } from "@/lib/auth";
import { clientOrigin } from "@/lib/client-host";
import { linkExpiry, linkToken } from "@/lib/client-link";
import { db } from "@/lib/db";
import { audit } from "@/lib/money";

/** A client has one working link: making a new one switches off the one before. */
export async function createClientLink(clientId: string) {
  const me = await requirePartner();
  if (clientOrigin()) {
    const id = randomUUID();
    await db.$transaction([
      db.clientLink.updateMany({ where: { clientId, revokedAt: null }, data: { revokedAt: new Date() } }),
      db.clientLink.create({ data: { id, clientId, tokenHash: hashToken(linkToken(id)), expiresAt: linkExpiry(), createdBy: me.id } }),
    ]);
    await audit(me.id, "client_link_created", "client", clientId);
  }
  redirect(`/clients/${clientId}?tab=docs`);
}

export async function revokeClientLink(clientId: string) {
  const me = await requirePartner();
  const { count } = await db.clientLink.updateMany({ where: { clientId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (count) await audit(me.id, "client_link_revoked", "client", clientId);
  redirect(`/clients/${clientId}?tab=docs&done=link-off`);
}
