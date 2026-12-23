import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { correctQuestion, deleteQuestion } from "@/lib/divo";
import { TEACHABLE } from "@/lib/divo-shared";
import { formatMoment } from "@/lib/format";
import { getDict, getI18n } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).divo.questions.title };
}

/** Only the signed-in partner's own questions, newest first (spec §4.14). */
export default async function DivoQuestionsPage() {
  const me = await requirePartner();
  const { t, lang } = await getI18n();
  const d = t.divo;
  const list = await db.divoQuestion.findMany({ where: { partnerId: me.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const topics = d.topics as Record<string, string>;

  return (
    <>
      <PageHeader title={d.questions.title} subtitle={d.questions.subtitle} back={{ href: "/divo", label: d.title }} />
      <div className="px-5">
        <Card>
          {list.length === 0 ? (
            <Empty title={d.questions.empty} />
          ) : (
            <ul className="divide-y divide-line">
              {list.map((x) => {
                const lost = x.engine === "self" && !x.topic && !x.taughtAs;
                return (
                  <li key={x.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p dir="auto" className="break-words text-sm font-semibold rtl:text-right">
                          {x.text}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">{formatMoment(x.createdAt, lang)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {x.taughtAs ? (
                          <Badge tone="good">{`${d.questions.learned}: ${topics[x.taughtAs] ?? x.taughtAs}`}</Badge>
                        ) : lost ? (
                          <Badge tone="warn">{d.questions.lost}</Badge>
                        ) : (
                          x.topic && topics[x.topic] && <Badge>{topics[x.topic]}</Badge>
                        )}
                        <form action={deleteQuestion.bind(null, x.id)}>
                          <button type="submit" aria-label={`${d.questions.delete}: ${x.text}`} title={d.questions.delete} className="flex size-10 items-center justify-center rounded-full text-muted">
                            <Trash2 size={16} aria-hidden />
                          </button>
                        </form>
                      </div>
                    </div>
                    {lost && (
                      <details className="mt-1">
                        <summary className="cursor-pointer py-1 text-xs font-semibold text-blue-tint">{d.teach.ask}</summary>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {TEACHABLE.map((topic) => (
                            <form key={topic} action={correctQuestion.bind(null, x.id, topic)}>
                              <button type="submit" className="rounded-full border border-blue/50 bg-blue/10 px-3 py-2 text-xs font-semibold">
                                {topics[topic]}
                              </button>
                            </form>
                          ))}
                        </div>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
