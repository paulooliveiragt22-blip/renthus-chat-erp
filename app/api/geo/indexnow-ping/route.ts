/**
 * Cron GEO: reenvia vitrine + cardápios ativos ao IndexNow (Bing / rede).
 * Auth: Bearer CRON_SECRET.
 */
import { NextResponse } from "next/server";
import {
    marketingIndexNowUrls,
    submitIndexNowUrls,
} from "@/lib/geo/submitIndexNow";
import { validateCronAuthorization } from "@/lib/security/cronAuth";
import { createAdminClient } from "@/lib/supabase/admin";
import { listPublicMenuSlugs } from "@/src/service/adapters/geo/listPublicMenuSlugs";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: Request) {
    const authError = validateCronAuthorization(req.headers.get("authorization"));
    if (authError) return authError;

    const t0 = Date.now();
    const menus = await listPublicMenuSlugs(createAdminClient());
    const urls = [
        ...marketingIndexNowUrls(),
        ...menus.flatMap((m) => [m.url]),
    ];
    const results = await submitIndexNowUrls(urls);

    return NextResponse.json({
        ok: results.every((r) => r.ok),
        urlCount: urls.length,
        results,
        durationMs: Date.now() - t0,
    });
}
