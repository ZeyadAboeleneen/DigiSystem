import type { Metadata } from "next";
import { requirePartner } from "@/lib/auth";
import { DivoChat } from "@/components/divo-chat";
import { getDict, getI18n } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDict()).divo.title };
}

// DIVO's page (spec §4.14): full screen, read-only answers from the live database.
export default async function Page() {
  await requirePartner();
  const { t, dir } = await getI18n();
  const d = t.divo;
  return (
    <DivoChat
      dir={dir}
      labels={{
        title: d.title,
        tagline: d.tagline,
        ready: d.ready,
        thinking: d.thinking,
        readOnly: d.readOnly,
        hello: d.hello,
        placeholder: d.placeholder,
        send: d.send,
        clear: d.clear,
        chips: d.chips,
        errors: d.errors,
        topics: d.topics,
        teach: d.teach,
        saved: d.questions.link,
      }}
    />
  );
}
