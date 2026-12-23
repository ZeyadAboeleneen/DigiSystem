import type { Metadata } from "next";
import { FileSignature, Plus } from "lucide-react";
import { requirePartner } from "@/lib/auth";
import { Badge, Card, Empty, PageHeader, PrimaryLink, RowLink } from "@/components/ui";
import { templateFieldList } from "@/lib/contracts";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.templates.title };
}

export default async function TemplatesPage() {
  await requirePartner();
  const { t } = await getI18n();
  const s = t.templates;
  const list = await db.contractTemplate.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });

  return (
    <>
      <PageHeader
        title={s.title}
        back={{ href: "/settings", label: t.settings.title }}
        action={
          <PrimaryLink href="/settings/templates/new">
            <Plus size={16} aria-hidden />
            {s.new}
          </PrimaryLink>
        }
      />
      <div className="px-5">
        <Card>
          {list.length === 0 ? (
            <Empty title={s.empty} />
          ) : (
            <div className="divide-y divide-line">
              {list.map((tpl) => (
                <RowLink key={tpl.id} href={`/settings/templates/${tpl.id}`}>
                  <span className="flex min-w-0 items-center gap-3">
                    <FileSignature size={18} aria-hidden className="shrink-0 text-blue-tint" />
                    <span className="min-w-0">
                      <span dir="auto" className="block truncate font-semibold">
                        {tpl.name}
                      </span>
                      <span className="block text-xs text-muted">
                        {s.blanks}: {templateFieldList(tpl.body).length}
                      </span>
                    </span>
                  </span>
                  {!tpl.active && <Badge>{s.inactive}</Badge>}
                </RowLink>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
