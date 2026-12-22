import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Card, SecondaryLink, SectionTitle } from "@/components/ui";
import type { Dict } from "@/i18n/en";

/** Opens WhatsApp with a ready message, in the language the partner picks. Nothing is sent from here. */
export function WhatsappCard({ links, clientId, t }: { links: { ar: string; en: string } | null; clientId: string; t: Dict }) {
  const w = t.whatsapp;
  return (
    <Card>
      <SectionTitle>{w.send}</SectionTitle>
      {links ? (
        <>
          <div className="flex flex-wrap gap-2">
            {(["ar", "en"] as const).map((l) => (
              <SecondaryLink key={l} href={links[l]} external>
                <MessageCircle size={16} aria-hidden className="text-green-tint" />
                <span lang={l}>{l === "ar" ? "بالعربي" : "In English"}</span>
              </SecondaryLink>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">{w.sendHint}</p>
        </>
      ) : (
        <p className="text-sm text-muted">
          {w.noNumber}{" "}
          <Link href={`/clients/${clientId}/edit`} className="font-semibold text-blue-tint">
            {w.addNumber}
          </Link>
        </p>
      )}
    </Card>
  );
}
