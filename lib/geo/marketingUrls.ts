import {
    ATTENDANCE_MARKETING_PATH,
    CANONICAL_APP_ORIGIN,
    appPublicOrigin,
} from "@/lib/marketing/hosts";
import { OFFICE_LANDING_VISIBLE } from "@/lib/marketing/officeLanding";
import type { EnvLike } from "@/lib/env/EnvLike";

/** Origem canônica da vitrine (www). */
export const CANONICAL_MARKETING_ORIGIN = "https://www.zampell.com.br";

export type MarketingPublicPath = {
    path: string;
    /** URL absoluta canônica. */
    url: string;
    changeFrequency: "daily" | "weekly" | "monthly";
    priority: number;
};

/** Páginas públicas da vitrine indexáveis. */
export function marketingPublicPaths(): MarketingPublicPath[] {
    const origin = CANONICAL_MARKETING_ORIGIN;
    const paths: MarketingPublicPath[] = [
        { path: "/", url: `${origin}/`, changeFrequency: "weekly", priority: 1 },
    ];
    if (OFFICE_LANDING_VISIBLE) {
        paths.push({
            path: ATTENDANCE_MARKETING_PATH,
            url: `${origin}${ATTENDANCE_MARKETING_PATH}`,
            changeFrequency: "weekly",
            priority: 0.8,
        });
    }
    return paths;
}

export function marketingSitemapUrl(): string {
    return `${CANONICAL_MARKETING_ORIGIN}/sitemap.xml`;
}

export function appSitemapUrl(env: EnvLike = process.env): string {
    return `${appPublicOrigin(env)}/sitemap.xml`;
}

export function marketingLlmsTxtUrl(): string {
    return `${CANONICAL_MARKETING_ORIGIN}/llms.txt`;
}

export function marketingLlmsFullTxtUrl(): string {
    return `${CANONICAL_MARKETING_ORIGIN}/llms-full.txt`;
}

export { CANONICAL_APP_ORIGIN };
