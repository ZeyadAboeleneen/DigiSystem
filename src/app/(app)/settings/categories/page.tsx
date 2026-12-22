import type { Metadata } from "next";
import { Eye, EyeOff, Plus } from "lucide-react";
import Link from "next/link";
import { Card, PageHeader, PrimaryLink, SectionTitle } from "@/components/ui";
import { requirePartner } from "@/lib/auth";
import { type Category, categoryName, listCategories } from "@/lib/categories";
import { getI18n } from "@/lib/i18n";
import { setCategoryHidden } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.categories.title };
}

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requirePartner();
  const { error } = await searchParams;
  const { t, lang } = await getI18n();
  const c = t.categories;
  const list = await listCategories();
  const hidden = list.filter((x) => x.hidden);

  const row = (x: Category) => (
    <li key={x.key} className="flex items-center justify-between gap-3 py-1.5">
      <Link href={`/settings/categories/${encodeURIComponent(x.key)}`} dir="auto" className="flex min-h-11 min-w-0 flex-1 items-center font-semibold rtl:text-right">
        <span className="truncate">{categoryName(x, lang)}</span>
      </Link>
      <form action={setCategoryHidden.bind(null, x.key, !x.hidden)}>
        <button type="submit" className="flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted">
          {x.hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
          {x.hidden ? c.show : c.hide}
          <span className="sr-only">{categoryName(x, lang)}</span>
        </button>
      </form>
    </li>
  );

  return (
    <>
      <PageHeader
        title={c.title}
        subtitle={c.subtitle}
        back={{ href: "/settings", label: t.settings.title }}
        action={
          <PrimaryLink href="/settings/categories/new">
            <Plus size={16} aria-hidden />
            {c.new}
          </PrimaryLink>
        }
      />
      <div className="space-y-4 px-5">
        {error === "last" && (
          <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            {c.lastOne}
          </p>
        )}
        <Card>
          <ul className="divide-y divide-line">{list.filter((x) => !x.hidden).map(row)}</ul>
        </Card>
        {hidden.length > 0 && (
          <Card>
            <SectionTitle>{c.hidden}</SectionTitle>
            <p className="mb-1 text-xs text-muted">{c.hiddenHint}</p>
            <ul className="divide-y divide-line">{hidden.map(row)}</ul>
          </Card>
        )}
      </div>
    </>
  );
}
