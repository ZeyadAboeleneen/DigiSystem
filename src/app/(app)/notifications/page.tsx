import type { Metadata } from "next";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { PushToggle } from "@/components/push-toggle";
import { Card, Empty, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { lastDailyRun } from "@/lib/daily-job";
import { db } from "@/lib/db";
import { fmt, formatDate, formatMoment } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { markAllRead, openNotification, runCheckNow } from "@/lib/notify-actions";
import { notificationText } from "@/lib/notify-text";
import { vapidPublicKey } from "@/lib/push";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.notifications.title };
}

const TONE: Record<string, string> = {
  renewal_due: "bg-warn",
  renewal_overdue: "bg-danger",
  invoice_overdue: "bg-danger",
  server_losing: "bg-danger",
  client_quiet: "bg-blue-tint",
  follow_up: "bg-green-tint",
  month_not_closed: "bg-warn",
};

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ checked?: string }> }) {
  await requirePartner();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const n = t.notifications;
  const [list, last] = await Promise.all([
    db.notification.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    lastDailyRun(),
  ]);
  const unread = list.filter((x) => !x.readAt).length;

  return (
    <>
      <PageHeader
        title={n.title}
        back={{ href: "/", label: t.nav.home }}
        action={
          unread > 0 ? (
            <form action={markAllRead}>
              <button type="submit" className="flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold">
                <CheckCheck size={16} aria-hidden />
                {n.markAllRead}
              </button>
            </form>
          ) : undefined
        }
      />
      <div className="space-y-4 px-5">
        {sp.checked !== undefined && <Notice>{fmt(n.checked, { n: Number(sp.checked) || 0 })}</Notice>}

        <Card>
          {list.length === 0 ? (
            <Empty title={n.empty} hint={n.emptyHint} />
          ) : (
            <ul className="divide-y divide-line">
              {list.map((x) => {
                const text = notificationText(x, t, lang);
                return (
                  <li key={x.id}>
                    <form action={openNotification.bind(null, x.id)}>
                      <button type="submit" className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-xl px-2 py-3 text-start active:bg-surface-2">
                        <span
                          aria-hidden
                          className={`mt-1.5 size-2.5 shrink-0 rounded-full ${x.readAt ? "bg-line" : (TONE[x.kind] ?? "bg-blue-tint")}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span dir="auto" className={`block ${x.readAt ? "font-semibold text-paper/80" : "font-bold"}`}>
                            {text.title}
                          </span>
                          {text.body && (
                            <span dir="auto" className="mt-0.5 block text-sm text-muted">
                              {text.body}
                            </span>
                          )}
                          <span className="mt-1 block text-xs text-muted">
                            {formatMoment(x.createdAt, lang)}
                            {!x.readAt && <span className="sr-only"> · {n.unread}</span>}
                          </span>
                        </span>
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <SectionTitle>
            <span className="inline-flex items-center gap-2">
              <Bell size={16} aria-hidden /> {n.pushTitle}
            </span>
          </SectionTitle>
          <PushToggle
            vapidKey={vapidPublicKey()}
            labels={{
              on: n.pushOn,
              off: n.pushOff,
              turnOn: n.pushTurnOn,
              turnOff: n.pushTurnOff,
              test: n.pushTest,
              testSent: n.pushTestSent,
              unsupported: n.pushUnsupported,
              installFirst: n.pushInstallFirst,
              denied: n.pushDenied,
              notConfigured: n.pushNotConfigured,
              working: t.app.saving,
            }}
          />
        </Card>

        <Card>
          <SectionTitle>{n.dailyTitle}</SectionTitle>
          <p className="text-sm text-muted">{n.dailyHint}</p>
          <p className="mt-2 text-xs text-muted">
            {last ? fmt(n.lastRun, { date: formatDate(last.day, lang), n: last.created }) : n.neverRan}
          </p>
          <form action={runCheckNow} className="mt-3">
            <button type="submit" className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold">
              <RefreshCw size={16} aria-hidden />
              {n.runNow}
            </button>
          </form>
        </Card>
      </div>
    </>
  );
}
