import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { buildRobots } from "@/lib/geo/robotsPolicy";
import { isMarketingHostname } from "@/lib/marketing/hosts";
import { resolveRequestHostname } from "@/lib/platform/resolvePlatformRequestHost";

export default async function robots(): Promise<MetadataRoute.Robots> {
    const host = resolveRequestHostname(await headers());
    return buildRobots(isMarketingHostname(host) ? "marketing" : "app");
}
