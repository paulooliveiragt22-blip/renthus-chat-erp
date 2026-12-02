import { buildLlmsTxt } from "@/lib/geo/buildLlmsTxt";

export const dynamic = "force-static";
export const revalidate = 3600;

export function GET(): Response {
    return new Response(buildLlmsTxt(), {
        headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600, s-maxage=3600",
        },
    });
}
