import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth";

/** Partner accounts are private (spec §4.10), so there is no list: each partner goes to their own. */
export default async function PartnersPage() {
  redirect(`/money/partners/${(await requirePartner()).id}`);
}
