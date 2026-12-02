import { COMPANY_INFO, HERO, SITE_CHAT_WHATSAPP_HREF } from "@/lib/marketing/copy";
import { CANONICAL_MARKETING_ORIGIN } from "@/lib/geo/marketingUrls";

const ORG_ID = `${CANONICAL_MARKETING_ORIGIN}/#organization`;
const APP_ID = `${CANONICAL_MARKETING_ORIGIN}/#software`;

/** Schema.org Organization + SoftwareApplication da vitrine. */
export function buildOrganizationGraph(): Record<string, unknown> {
    const addressLine = COMPANY_INFO.split("\n")[1] ?? "";
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Organization",
                "@id": ORG_ID,
                name: "Zampell",
                legalName: "Renthus Tecnologia da Informação Ltda.",
                url: `${CANONICAL_MARKETING_ORIGIN}/`,
                logo: `${CANONICAL_MARKETING_ORIGIN}/brand/renthus-mark.png`,
                sameAs: [SITE_CHAT_WHATSAPP_HREF],
                address: {
                    "@type": "PostalAddress",
                    streetAddress: "Av. Paulista, 1636, Conj. 4, 15º andar",
                    addressLocality: "São Paulo",
                    addressRegion: "SP",
                    addressCountry: "BR",
                    description: addressLine,
                },
                taxID: "64.089.440/0001-40",
            },
            {
                "@type": "SoftwareApplication",
                "@id": APP_ID,
                name: "Zampell",
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web",
                url: `${CANONICAL_MARKETING_ORIGIN}/`,
                description: `${HERO.lead} ${HERO.beforeAccent} ${HERO.accent}. ${HERO.subtitle}`,
                offers: {
                    "@type": "Offer",
                    url: `${CANONICAL_MARKETING_ORIGIN}/#planos`,
                    priceCurrency: "BRL",
                    availability: "https://schema.org/InStock",
                },
                provider: { "@id": ORG_ID },
                inLanguage: "pt-BR",
            },
        ],
    };
}
