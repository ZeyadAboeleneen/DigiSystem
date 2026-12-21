import { cronAuthorized } from "@/lib/cron";
import { lastDailyRun, runDailyJob } from "@/lib/daily-job";
import { todayCairo } from "@/lib/format";

// POST /api/cron/daily — the daily check (spec §8). Called by the scheduler in instrumentation.ts
// (or any outside cron) with "Authorization: Bearer <secret>". Runs at most once per Cairo day
// unless ?force=1 is given.
export async function POST(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const force = new URL(request.url).searchParams.get("force") === "1";
  const last = await lastDailyRun();
  if (!force && last?.day === todayCairo()) return Response.json({ skipped: "already_ran", last });
  const result = await runDailyJob();
  return Response.json(result);
}
