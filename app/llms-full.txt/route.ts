import { buildLlmsFullTxt } from "@/lib/geo/buildLlmsTxt";
import { createAdminClient } from "@/lib/supabase/admin";
import { listPublicMenuSlugs } from "@/src/service/adapters/geo/listPublicMenuSlugs";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export async function GET(): Promise<Response> {
    let menus: { slug: string; displayName: string; url: string }[] = [];
    try {
        menus = await listPublicMenuSlugs(createAdminClient());
    } catch (error: unknown) {
        console.warn("[geo] llms-full menus", error instanceof Error ? error.message : "failed");
    }

    return new Response(buildLlmsFullTxt(menus), {
        headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600, s-maxage=3600",
        },
    });
}
