import type { Metadata } from "next";
import { Bell, Check, FileSignature, LogOut, MessageCircle, Pencil, ScanFace, Server, Tags } from "lucide-react";
import { Card, RowLink, PageHeader, SecondaryLink, SectionTitle } from "@/components/ui";
import { setLanguage } from "@/lib/actions";
import { otherSessions, requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { business } from "@/lib/documents";
import { fmt, valueDir } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { logout, logoutOthers } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.settings.title };
}

const LANGS = [
  { code: "en", label: "English" },
  { code: "ar", label: "العربية" },
] as const;

export default async function SettingsPage() {
  const me = await requirePartner();
  const { t, lang } = await getI18n();
  const s = t.settings;
  const [partners, biz, others] = await Promise.all([
    db.partner.findMany({ orderBy: { name: "asc" } }),
    business(),
    otherSessions(me.id),
  ]);

  return (
    <>
      <PageHeader title={s.title} back={{ href: "/", label: t.nav.home }} />
      <div className="space-y-4 px-5">
        <Card>
          <SectionTitle>{s.language}</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            {LANGS.map((l) => (
              <form key={l.code} action={setLanguage.bind(null, l.code)}>
                <button
                  type="submit"
                  lang={l.code}
                  aria-pressed={lang === l.code}
                  className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-bold transition-colors ${
                    lang === l.code ? "border-blue bg-blue text-paper" : "border-line text-muted"
                  }`}
                >
                  {lang === l.code && <Check size={16} aria-hidden />}
                  {l.label}
                </button>
              </form>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{s.languageHint}</p>
        </Card>

        <Card className="divide-y divide-line py-2">
          <RowLink href="/settings/servers">
            <span className="flex items-center gap-3">
              <Server size={18} aria-hidden className="text-blue-tint" />
              <span>
                <span className="block font-semibold">{s.servers}</span>
                <span className="block text-xs text-muted">{s.serversHint}</span>
              </span>
            </span>
          </RowLink>
          <RowLink href="/settings/templates">
            <span className="flex items-center gap-3">
              <FileSignature size={18} aria-hidden className="text-blue-tint" />
              <span>
                <span className="block font-semibold">{s.templates}</span>
                <span className="block text-xs text-muted">{s.templatesHint}</span>
              </span>
            </span>
          </RowLink>
          <RowLink href="/settings/categories">
            <span className="flex items-center gap-3">
              <Tags size={18} aria-hidden className="text-blue-tint" />
              <span>
                <span className="block font-semibold">{s.categories}</span>
                <span className="block text-xs text-muted">{s.categoriesHint}</span>
              </span>
            </span>
          </RowLink>
          <RowLink href="/settings/whatsapp">
            <span className="flex items-center gap-3">
              <MessageCircle size={18} aria-hidden className="text-blue-tint" />
              <span>
                <span className="block font-semibold">{s.whatsapp}</span>
                <span className="block text-xs text-muted">{s.whatsappHint}</span>
              </span>
            </span>
          </RowLink>
          <RowLink href="/notifications">
            <span className="flex items-center gap-3">
              <Bell size={18} aria-hidden className="text-blue-tint" />
              <span>
                <span className="block font-semibold">{s.notifications}</span>
                <span className="block text-xs text-muted">{s.notificationsHint}</span>
              </span>
            </span>
          </RowLink>
          <RowLink href="/settings/passkeys">
            <span className="flex items-center gap-3">
              <ScanFace size={18} aria-hidden className="text-blue-tint" />
              <span>
                <span className="block font-semibold">{s.passkeys}</span>
                <span className="block text-xs text-muted">{s.passkeysHint}</span>
              </span>
            </span>
          </RowLink>
        </Card>

        <Card>
          <SectionTitle>{s.partners}</SectionTitle>
          <ul className="divide-y divide-line">
            {partners.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <span className="font-semibold">
                  {p.name}
                  {p.id === me.id && <span className="ms-2 text-xs text-green-tint">{s.you}</span>}
                </span>
                <span dir="ltr" className="truncate text-xs text-muted">
                  {p.email}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <SecondaryLink href="/settings/email">
              <Pencil size={16} aria-hidden />
              {s.emailEdit}
            </SecondaryLink>
          </div>
        </Card>

        <Card>
          <SectionTitle>{s.business}</SectionTitle>
          <dl className="space-y-2 text-sm">
            {[
              [s.bizName, lang === "ar" ? biz.name : (biz.name_en ?? biz.name)],
              [s.bizAddress, biz.address],
              [s.bizPhone, biz.phone],
              [s.bizEmail, biz.email],
              [s.bizSite, biz.site],
              ...(biz.extra ?? []).map((x) => [x.label, x.value]),
            ].map(([label, value], i) => (
              <div key={i} className="flex justify-between gap-4">
                <dt className="text-muted">{label}</dt>
                <dd className="text-end">{value ? <span dir={valueDir(value)}>{value}</span> : "—"}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4">
            <SecondaryLink href="/settings/business">
              <Pencil size={16} aria-hidden />
              {s.bizEdit}
            </SecondaryLink>
          </div>
        </Card>

        <Card>
          <SectionTitle>{s.devices}</SectionTitle>
          <p className="text-sm text-muted">{others > 0 ? fmt(s.devicesOther, { n: others }) : s.devicesNone}</p>
          {others > 0 && (
            <form action={logoutOthers}>
              <button type="submit" className="mt-3 h-12 w-full rounded-2xl border border-line text-sm font-bold">
                {s.devicesOut}
              </button>
            </form>
          )}
          <p className="mt-2 text-xs text-muted">{s.devicesHint}</p>
        </Card>

        <form action={logout}>
          <button
            type="submit"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-sm font-bold text-danger"
          >
            <LogOut size={18} aria-hidden />
            {t.auth.logout}
          </button>
        </form>
      </div>
    </>
  );
}
