import "server-only";
import { PriceHint } from "@/components/price-hint";
import type { FormInsight } from "@/components/smart-form";
import type { Dict } from "@/i18n/en";
import type { Lang } from "@/lib/format";
import { allPriceStats, priceKey } from "@/lib/prices";
import { CURRENCIES, ENGAGEMENT_SIZES, ENGAGEMENT_TYPES } from "@/lib/schemas";

/** Price intelligence (spec §4.13): one note per type / size / currency, shown as they are chosen. */
export async function priceInsight(t: Dict, lang: Lang): Promise<FormInsight> {
  const stats = await allPriceStats();
  const items: FormInsight["items"] = {};
  for (const type of ENGAGEMENT_TYPES)
    for (const size of ["", ...ENGAGEMENT_SIZES])
      for (const currency of CURRENCIES)
        items[priceKey(type, size, currency)] = <PriceHint stats={stats(type, size, currency)} t={t} lang={lang} type={type} size={size} />;
  return { after: "currency", watch: ["type", "size", "currency"], items };
}
