import type { MetadataRoute } from "next";
import { appSitemapUrl, marketingSitemapUrl } from "@/lib/geo/marketingUrls";

/** Crawlers de busca/citação (não treino genérico). */
export const AI_SEARCH_USER_AGENTS = [
    "OAI-SearchBot",
    "ChatGPT-User",
    "PerplexityBot",
    "Perplexity-User",
    "Claude-SearchBot",
    "Claude-User",
    "ClaudeBot",
    "Google-Extended",
    "Applebot-Extended",
] as const;

const DISALLOW_ADMIN = [
    "/api/",
    "/pdv",
    "/pedidos",
    "/produtos",
    "/estoque",
    "/financeiro",
    "/clientes",
    "/configuracoes",
    "/platform",
    "/chat/",
    "/fila",
    "/mesas",
    "/campanhas",
    "/logout",
    "/onboarding",
] as const;

const ALLOW_PUBLIC = [
    "/",
    "/inicio",
    "/c/",
    "/agente",
    "/atendimento",
    "/signup",
    "/llms.txt",
    "/llms-full.txt",
] as const;

type Rule = {
    userAgent: string | string[];
    allow: string[];
    disallow: string[];
};

function ruleFor(userAgent: string | string[]): Rule {
    return {
        userAgent,
        allow: [...ALLOW_PUBLIC],
        disallow: [...DISALLOW_ADMIN],
    };
}

export type RobotsAudience = "marketing" | "app";

/** Política robots para a vitrine ou o app (mesmo Next, hosts diferentes). */
export function buildRobots(audience: RobotsAudience): MetadataRoute.Robots {
    const sitemap = audience === "marketing" ? marketingSitemapUrl() : appSitemapUrl();
    return {
        rules: [ruleFor("*"), ...AI_SEARCH_USER_AGENTS.map((ua) => ruleFor(ua))],
        sitemap,
        host: audience === "marketing" ? "www.zampell.com.br" : undefined,
    };
}
