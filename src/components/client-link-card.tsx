import { ExternalLink, MessageCircle } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Card, SecondaryLink, SectionTitle } from "@/components/ui";
import type { Dict } from "@/i18n/en";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { clientOrigin } from "@/lib/client-host";
import { activeLink } from "@/lib/client-link";
import { createClientLink, revokeClientLink } from "@/lib/client-link-actions";
import { fmt, formatDate, type Lang } from "@/lib/format";
import { whatsappNumber } from "@/lib/whatsapp";

/** The client's private page (spec Phase 9): make it, send it, switch it off. */
export async function ClientLinkCard({ client, t, lang }: { client: { id: string; name: string; phone: string | null }; t: Dict; lang: Lang }) {
  const c = t.clientLink;
  const ready = !!clientOrigin();
  const link = await activeLink(client.id);
  const number = whatsappNumber(client.phone);
  const wa = (l: Lang) =>
    `https://wa.me/${number}?text=${encodeURIComponent(fmt((l === "ar" ? ar : en).clientLink.message, { client: client.name, link: `${link?.url}?lang=${l}` }))}`;

  return (
    <Card>
      <SectionTitle>{c.title}</SectionTitle>
      <p className="text-xs text-muted">{c.shows}</p>
      {link?.url && (
        <>
          <p dir="ltr" className="mt-3 truncate rounded-xl bg-surface-2 px-3 py-2.5 text-xs select-all">{link.url}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={link.url} label={c.copy} done={c.copied} />
            <SecondaryLink href={link.url} external>
              <ExternalLink size={16} aria-hidden />
              {c.preview}
            </SecondaryLink>
            {number &&
              (["ar", "en"] as const).map((l) => (
                <SecondaryLink key={l} href={wa(l)} external>
                  <MessageCircle size={16} aria-hidden className="text-green-tint" />
                  <span lang={l}>{l === "ar" ? "بالعربي" : "In English"}</span>
                </SecondaryLink>
              ))}
          </div>
        </>
      )}
      {link ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">{link.url ? fmt(c.until, { date: formatDate(link.expiresAt, lang) }) : c.unreadable}</p>
          <form action={revokeClientLink.bind(null, client.id)}>
            <button type="submit" className="h-10 shrink-0 rounded-full px-3 text-[13px] font-semibold text-danger">
              {c.off}
            </button>
          </form>
        </div>
      ) : ready ? (
        <form action={createClientLink.bind(null, client.id)} className="mt-3">
          <button type="submit" className="flex h-10 items-center rounded-full border border-line px-3.5 text-[13px] font-semibold transition active:scale-[0.97]">
            {c.make}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-warn">{c.notReady}</p>
      )}
    </Card>
  );
}
