import type { MetadataRoute } from "next";
import { marketingPublicPaths } from "@/lib/geo/marketingUrls";
import { createAdminClient } from "@/lib/supabase/admin";
import { listPublicMenuSlugs } from "@/src/service/adapters/geo/listPublicMenuSlugs";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const marketing = marketingPublicPaths().map((p) => ({
        url: p.url,
        lastModified: new Date(),
        changeFrequency: p.changeFrequency,
        priority: p.priority,
    }));

    let menus: MetadataRoute.Sitemap = [];
    try {
        const rows = await listPublicMenuSlugs(createAdminClient());
        menus = rows.map((row) => ({
            url: row.url,
            lastModified: new Date(row.updatedAt),
            changeFrequency: "daily" as const,
            priority: 0.7,
        }));
    } catch (error: unknown) {
        console.warn("[geo] sitemap menus", error instanceof Error ? error.message : "failed");
    }

    return [...marketing, ...menus];
}
