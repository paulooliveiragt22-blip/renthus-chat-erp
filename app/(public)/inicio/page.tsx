import type { Metadata } from "next";
import { headers } from "next/headers";
import { JsonLd } from "@/components/geo/JsonLd";
import { MarketingHome } from "@/components/marketing/MarketingHome";
import { buildFaqPageJsonLd } from "@/lib/geo/buildJsonLd/faqPage";
import { buildOrganizationGraph } from "@/lib/geo/buildJsonLd/organization";
import { CANONICAL_MARKETING_ORIGIN } from "@/lib/geo/marketingUrls";
import { HERO } from "@/lib/marketing/copy";
import { isMarketingHostname } from "@/lib/marketing/hosts";
import { resolveRequestHostname } from "@/lib/platform/resolvePlatformRequestHost";
import { createAdminClient } from "@/lib/supabase/admin";
import { readSiteChatPublicCompany } from "@/src/service/adapters/site/siteChatRpc";
import { ZAMPELL_SERVICE_COMPANY_ID } from "@/src/service/application/siteChatCompany";

const TITLE = "Zampell Delivery — pedido no WhatsApp, sem comissão por venda";
const DESCRIPTION = `${HERO.lead} ${HERO.beforeAccent} ${HERO.accent}. ${HERO.subtitle}`;

export const metadata: Metadata = {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: `${CANONICAL_MARKETING_ORIGIN}/` },
    openGraph: {
        type: "website",
        locale: "pt_BR",
        url: `${CANONICAL_MARKETING_ORIGIN}/`,
        siteName: "Zampell",
        title: TITLE,
        description: DESCRIPTION,
        images: [{ url: `${CANONICAL_MARKETING_ORIGIN}/brand/renthus-mark.png` }],
    },
    twitter: {
        card: "summary_large_image",
        title: TITLE,
        description: DESCRIPTION,
    },
    robots: { index: true, follow: true },
};

export default async function InicioPage() {
    const host = resolveRequestHostname(await headers());
    const siteChat = await loadZampellChat();
    return (
        <>
            <JsonLd data={buildOrganizationGraph()} />
            <JsonLd data={buildFaqPageJsonLd()} />
            <MarketingHome linkToApp={isMarketingHostname(host)} siteChat={siteChat} />
        </>
    );
}

async function loadZampellChat(): Promise<{ publicKey: string; companyName: string; replies: string[] } | null> {
    try {
        const profile = await readSiteChatPublicCompany(createAdminClient(), ZAMPELL_SERVICE_COMPANY_ID);
        if (!profile?.publicKey) return null;
        return {
            publicKey: profile.publicKey,
            companyName: profile.companyName,
            replies: profile.replies,
        };
    } catch (error: unknown) {
        console.warn("[site-chat] landing", error instanceof Error ? error.message : "failed");
        return null;
    }
}
