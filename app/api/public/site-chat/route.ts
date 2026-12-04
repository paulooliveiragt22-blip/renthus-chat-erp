import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceIpRateLimitAsync } from "@/lib/security/rateLimit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
    readSiteChat,
    readSiteChatPublic,
    readSiteChatPublicCompany,
    type SiteChatPublic,
} from "@/src/service/adapters/site/siteChatRpc";
import { runSiteChatTurn } from "@/src/service/application/runSiteChatTurn";
import { ZAMPELL_SERVICE_COMPANY_ID } from "@/src/service/application/siteChatCompany";
import {
    SITE_CHAT_COOKIE,
    SITE_CHAT_IP_CAP_TEXT,
    SITE_CHAT_IP_LIMIT,
    SITE_CHAT_IP_WINDOW_MS,
    SITE_CHAT_MESSAGE_CAP,
    allowedSiteChatOrigin,
    siteChatRequestAllowed,
} from "@/src/service/domain/siteChat";
import { siteChatPostSchema } from "@/src/service/http/schemas";
import type { SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 60;

const sessionIdSchema = z.string().uuid();

function sessionFromCookie(value: string | undefined): string | null {
    const parsed = sessionIdSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
}

function requestedKey(raw: string | null): { ok: true; key: string | null } | { ok: false } {
    if (raw == null || raw.trim().length === 0) return { ok: true, key: null };
    const parsed = sessionIdSchema.safeParse(raw);
    return parsed.success ? { ok: true, key: parsed.data } : { ok: false };
}

function requestOrigin(req: Request): string | null {
    return allowedSiteChatOrigin(req.headers.get("origin"));
}

function rejectForeignOrigin(req: Request): NextResponse | null {
    const raw = req.headers.get("origin");
    if (siteChatRequestAllowed(raw, req.headers.get("sec-fetch-site"))) return null;
    return NextResponse.json({ error: "origin" }, { status: 403 });
}

function withCors(response: NextResponse, origin: string | null): NextResponse {
    if (!origin) return response;
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type, X-Site-Chat-Key, X-Site-Chat-Session");
    response.headers.set("Access-Control-Max-Age", "86400");
    return response;
}

function withSession(body: unknown, sessionId: string, origin: string | null, status = 200): NextResponse {
    const payload = body && typeof body === "object" && !Array.isArray(body) ? { ...body, sessionId } : body;
    const response = NextResponse.json(payload, { status });
    response.cookies.set(SITE_CHAT_COOKIE, sessionId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24,
    });
    return withCors(response, origin);
}

export async function OPTIONS(req: Request) {
    const origin = requestOrigin(req);
    if (!origin) return new NextResponse(null, { status: 204 });
    return withCors(new NextResponse(null, { status: 204 }), origin);
}

async function resolveCompany(admin: SupabaseClient, key: string | null): Promise<SiteChatPublic | null> {
    if (key) return readSiteChatPublic(admin, key);
    return readSiteChatPublicCompany(admin, ZAMPELL_SERVICE_COMPANY_ID);
}

function publicBody(profile: SiteChatPublic) {
    return {
        companyName: profile.companyName,
        replies: profile.replies,
    };
}

export async function GET(req: Request) {
    const origin = requestOrigin(req);
    const foreign = rejectForeignOrigin(req);
    if (foreign) return foreign;
    const limited = await enforceIpRateLimitAsync(req, "site_chat_read", 120, SITE_CHAT_IP_WINDOW_MS, {
        messages: [],
        remaining: SITE_CHAT_MESSAGE_CAP,
    });
    if (limited) return withCors(limited, origin);
    const key = requestedKey(req.headers.get("x-site-chat-key"));
    if (!key.ok) {
        return withCors(NextResponse.json({ error: "not_found" }, { status: 404 }), origin);
    }
    const sessionParam = requestedKey(req.headers.get("x-site-chat-session"));
    if (!sessionParam.ok) {
        return withCors(NextResponse.json({ error: "not_found" }, { status: 404 }), origin);
    }
    try {
        const admin = createAdminClient();
        const profile = await resolveCompany(admin, key.key);
        if (!profile) return withCors(NextResponse.json({ error: "not_found" }, { status: 404 }), origin);
        const sessionId = sessionFromCookie((await cookies()).get(SITE_CHAT_COOKIE)?.value) ?? sessionParam.key;
        const read = sessionId
            ? await readSiteChat(admin, profile.companyId, sessionId)
            : { messages: [], remaining: SITE_CHAT_MESSAGE_CAP };
        return withCors(NextResponse.json({ ...publicBody(profile), ...read, sessionId }), origin);
    } catch (error: unknown) {
        console.warn("[site-chat] read", error instanceof Error ? error.message : "failed");
        return withCors(NextResponse.json({ messages: [], remaining: SITE_CHAT_MESSAGE_CAP }, { status: 503 }), origin);
    }
}

export async function POST(req: Request) {
    const origin = requestOrigin(req);
    const foreign = rejectForeignOrigin(req);
    if (foreign) return foreign;
    const limited = await enforceIpRateLimitAsync(req, "site_chat", SITE_CHAT_IP_LIMIT, SITE_CHAT_IP_WINDOW_MS, {
        reply: SITE_CHAT_IP_CAP_TEXT,
        links: [],
        remaining: null,
    });
    if (limited) return withCors(limited, origin);
    const parsed = siteChatPostSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
        return withCors(NextResponse.json({ reply: "Escreva uma mensagem curta.", links: [] }, { status: 400 }), origin);
    }
    const sessionId = sessionFromCookie((await cookies()).get(SITE_CHAT_COOKIE)?.value) ?? parsed.data.sessionId ?? null;
    let admin;
    try {
        admin = createAdminClient();
    } catch (error: unknown) {
        console.warn("[site-chat] admin", error instanceof Error ? error.message : "failed");
        return withCors(NextResponse.json({ reply: "Não consegui responder agora.", links: [] }, { status: 503 }), origin);
    }
    const profile = await resolveCompany(admin, parsed.data.key ?? null).catch(() => null);
    if (!profile) {
        return withCors(NextResponse.json({ reply: "Este chat não está disponível.", links: [] }, { status: 404 }), origin);
    }
    const result = await runSiteChatTurn(admin, {
        companyId: profile.companyId,
        text: parsed.data.text,
        sessionId,
        reset: parsed.data.reset === true,
        offeringId: parsed.data.offeringId,
        whatsappPhone: profile.whatsappPhone,
    });
    if (result.kind === "ok") {
        return withSession(
            { reply: result.reply, links: result.links, cards: result.cards, form: result.form, remaining: result.remaining },
            result.sessionId,
            origin
        );
    }
    if (result.kind === "session_cap") {
        return withSession(
            { reply: result.reply, links: [], remaining: 0 },
            result.sessionId,
            origin,
            429
        );
    }
    if (result.kind === "invalid") {
        return withCors(NextResponse.json({ reply: "Escreva uma mensagem curta.", links: [] }, { status: 400 }), origin);
    }
    if (result.kind === "retry") {
        return withCors(NextResponse.json({ reply: "Não consegui responder agora. Tente de novo em instantes.", links: [] }, { status: 503 }), origin);
    }
    return withCors(NextResponse.json({ reply: "Não consegui responder agora.", links: [] }, { status: 503 }), origin);
}
