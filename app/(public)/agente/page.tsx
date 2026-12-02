import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { JsonLd } from "@/components/geo/JsonLd";
import { AttendanceHome } from "@/components/marketing/AttendanceHome";
import { buildOrganizationGraph } from "@/lib/geo/buildJsonLd/organization";
import { CANONICAL_MARKETING_ORIGIN } from "@/lib/geo/marketingUrls";
import { isMarketingHostname } from "@/lib/marketing/hosts";
import { OFFICE_LANDING_VISIBLE } from "@/lib/marketing/officeLanding";
import { resolveRequestHostname } from "@/lib/platform/resolvePlatformRequestHost";
import { createAdminClient } from "@/lib/supabase/admin";
import { readSiteChatPublicCompany } from "@/src/service/adapters/site/siteChatRpc";
import { ZAMPELL_SERVICE_COMPANY_ID } from "@/src/service/application/siteChatCompany";

const TITLE = "Zampell Office — agente de IA no WhatsApp";
const DESCRIPTION =
    "Agente de IA direto no WhatsApp. Atendimento 24h, agenda e mensagens para quem parou na conversa. Mensal R$ 159 ou anual R$ 99,90 por mês.";
const CANONICAL = `${CANONICAL_MARKETING_ORIGIN}/atendimento`;

export const metadata: Metadata = {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: CANONICAL },
    openGraph: {
        type: "website",
        locale: "pt_BR",
        url: CANONICAL,
        siteName: "Zampell",
        title: TITLE,
        description: DESCRIPTION,
    },
    robots: { index: OFFICE_LANDING_VISIBLE, follow: OFFICE_LANDING_VISIBLE },
};

export default async function AgentePage() {
    if (!OFFICE_LANDING_VISIBLE) redirect("/inicio");
    const host = resolveRequestHostname(await headers());
    const siteChat = await loadZampellChat();
    return (
        <>
            <JsonLd data={buildOrganizationGraph()} />
            <AttendanceHome linkToApp={isMarketingHostname(host)} siteChat={siteChat} />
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
        console.warn("[site-chat] atendimento", error instanceof Error ? error.message : "failed");
        return null;
    }
}
