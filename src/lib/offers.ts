import "server-only";
import { db } from "@/lib/db";
import { parseDay, todayCairo } from "@/lib/format";
import { OFFER_OPEN } from "@/lib/schemas";

// Possible clients (spec Phase 8). An offer is an engagement that hasn't been agreed yet, so agreeing
// only changes its status. Every sum in the app reads agreed work and payments, never offers.

/** Open offers whose follow-up day is today or already passed. */
export function dueFollowUps() {
  return db.engagement.findMany({
    where: { status: { in: [...OFFER_OPEN] }, followUpAt: { lte: parseDay(todayCairo()) } },
    include: { client: { select: { name: true } } },
    orderBy: [{ followUpAt: "asc" }, { createdAt: "asc" }],
  });
}
