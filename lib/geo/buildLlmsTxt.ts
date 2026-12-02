import {
    COMPANY_INFO,
    FAQ_ITEMS,
    HERO,
    PLAN_CARD_PITCH,
    PLAN_FEATURE_BLURBS,
} from "@/lib/marketing/copy";
import {
    CANONICAL_MARKETING_ORIGIN,
    marketingLlmsFullTxtUrl,
    marketingLlmsTxtUrl,
} from "@/lib/geo/marketingUrls";
import { OFFICE_LANDING_VISIBLE } from "@/lib/marketing/officeLanding";
import { ATTENDANCE_MARKETING_PATH } from "@/lib/marketing/hosts";

export type PublicMenuDirectoryRow = {
    slug: string;
    displayName: string;
    url: string;
};

function featureLabels(key: keyof typeof PLAN_FEATURE_BLURBS): string {
    return PLAN_FEATURE_BLURBS[key]
        .filter((row): row is { kind: "item"; label: string; ai?: boolean } => row.kind === "item")
        .map((row) => row.label)
        .join("; ");
}

/** Markdown curto (padrão llmstxt.org) para a vitrine Zampell. */
export function buildLlmsTxt(): string {
    const links = [
        `- [Início](${CANONICAL_MARKETING_ORIGIN}/): página de vendas do delivery`,
        `- [Planos](${CANONICAL_MARKETING_ORIGIN}/#planos): Essencial, Pro e Market`,
        `- [FAQ](${CANONICAL_MARKETING_ORIGIN}/#faq): dúvidas frequentes`,
        `- [Criar conta](https://app.zampell.com.br/signup): signup no app`,
        `- [Cardápios públicos](https://app.zampell.com.br/c/): path /c/{slug} por loja`,
        `- [llms-full.txt](${marketingLlmsFullTxtUrl()}): FAQ completo e diretório de lojas`,
    ];
    if (OFFICE_LANDING_VISIBLE) {
        links.splice(
            1,
            0,
            `- [Atendimento](${CANONICAL_MARKETING_ORIGIN}${ATTENDANCE_MARKETING_PATH}): oferta Office (agente + agenda)`
        );
    }

    return [
        "# Zampell",
        "",
        `> ${HERO.lead} ${HERO.beforeAccent} ${HERO.accent}. ${HERO.subtitle}`,
        "",
        "Zampell é a plataforma da Renthus para hamburgueria, pizzaria, restaurante e delivery:",
        "agente de IA no WhatsApp da loja, cardápio web no navegador e PDV no balcão —",
        "mensalidade fixa, sem comissão por pedido.",
        "",
        "## Links principais",
        "",
        ...links,
        "",
        "## Planos (resumo)",
        "",
        `- Essencial: ${PLAN_CARD_PITCH.essencial} — ${featureLabels("essencial")}`,
        `- Pro: ${PLAN_CARD_PITCH.pro} — ${featureLabels("pro")}`,
        `- Market: ${PLAN_CARD_PITCH.market} — ${featureLabels("market")}`,
        "",
        "## Empresa",
        "",
        COMPANY_INFO.replace(/\n/g, " "),
        "",
        `Fonte canônica: ${marketingLlmsTxtUrl()}`,
        "",
    ].join("\n");
}

/** Versão expandida: FAQ + diretório público de cardápios ativos. */
export function buildLlmsFullTxt(menus: PublicMenuDirectoryRow[]): string {
    const faqBlock = FAQ_ITEMS.map((item) => `### ${item.q}\n\n${item.a}`).join("\n\n");
    const menuBlock =
        menus.length === 0
            ? "_Nenhuma loja com cardápio público ativo no momento._"
            : menus
                  .map((m) => `- [${m.displayName}](${m.url}) (\`/c/${m.slug}\`)`)
                  .join("\n");

    return [
        buildLlmsTxt().trimEnd(),
        "",
        "## FAQ",
        "",
        faqBlock,
        "",
        "## Cardápios públicos ativos",
        "",
        "Lista gerada a partir dos menus com `company_menu_profile.is_active` e empresa ativa.",
        "Cada URL é a vitrine de pedidos da loja (sem login).",
        "",
        menuBlock,
        "",
    ].join("\n");
}
