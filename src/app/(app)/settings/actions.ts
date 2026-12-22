"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { destroyOtherSessions, destroySession, requirePartner } from "@/lib/auth";

export async function logoutOthers() {
  const me = await requirePartner();
  await destroyOtherSessions(me.id);
  revalidatePath("/settings");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
