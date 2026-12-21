// Runs once when the server starts. It schedules the daily check (spec §8): every 15 minutes it
// asks the app's own /api/cron/daily to run, and the route itself makes sure that happens only
// once per Cairo day, from 09:00. Nothing to install on the host, and a restart can't double it.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DAILY_JOB === "off") return;
  const { cairoHour, cronSecret } = await import("@/lib/cron");

  const port = process.env.PORT || "3000";
  const tick = async () => {
    const secret = cronSecret();
    if (!secret || cairoHour() < 9) return;
    try {
      await fetch(`http://127.0.0.1:${port}/api/cron/daily`, {
        method: "POST",
        headers: { authorization: `Bearer ${secret}` },
      });
    } catch {
      // The server may still be starting; the next tick tries again.
    }
  };
  setTimeout(tick, 30_000);
  setInterval(tick, 15 * 60_000).unref?.();
}
