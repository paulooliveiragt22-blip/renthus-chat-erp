import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPublicMenuAbsoluteUrl } from "@/lib/public-menu/appBaseUrl";
import { parseMenuSlug } from "@/lib/public-menu/slug";

export type PublicMenuSlugRow = {
    slug: string;
    displayName: string;
    updatedAt: string;
    url: string;
};

type RpcRow = {
    slug: string;
    display_name: string;
    updated_at: string;
    custom_domain: string | null;
    custom_domain_verified: boolean;
};

function asRow(raw: unknown): RpcRow | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    if (typeof o.slug !== "string" || typeof o.display_name !== "string") return null;
    if (typeof o.updated_at !== "string") return null;
    return {
        slug: o.slug,
        display_name: o.display_name,
        updated_at: o.updated_at,
        custom_domain: typeof o.custom_domain === "string" ? o.custom_domain : null,
        custom_domain_verified: o.custom_domain_verified === true,
    };
}

/** Lista cardápios públicos ativos via RPC (service_role). */
export async function listPublicMenuSlugs(
    admin: SupabaseClient
): Promise<PublicMenuSlugRow[]> {
    const { data, error } = await admin.rpc("rpc_list_public_menu_slugs");
    if (error) {
        console.error("[geo] rpc_list_public_menu_slugs:", error.message);
        return [];
    }
    if (!Array.isArray(data)) return [];

    const out: PublicMenuSlugRow[] = [];
    for (const item of data) {
        const row = asRow(item);
        if (!row) continue;
        const parsed = parseMenuSlug(row.slug);
        if (!parsed.ok) continue;
        out.push({
            slug: parsed.slug,
            displayName: row.display_name.trim() || parsed.slug,
            updatedAt: row.updated_at,
            url: buildPublicMenuAbsoluteUrl(parsed.slug, {
                customDomain: row.custom_domain,
                customDomainVerified: row.custom_domain_verified,
            }),
        });
    }
    return out;
}
