import { FAQ_ITEMS } from "@/lib/marketing/copy";
import { CANONICAL_MARKETING_ORIGIN } from "@/lib/geo/marketingUrls";

/** Schema.org FAQPage a partir do FAQ canônico da landing. */
export function buildFaqPageJsonLd(): Record<string, unknown> {
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "@id": `${CANONICAL_MARKETING_ORIGIN}/#faq`,
        url: `${CANONICAL_MARKETING_ORIGIN}/#faq`,
        mainEntity: FAQ_ITEMS.map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: {
                "@type": "Answer",
                text: item.a,
            },
        })),
    };
}
