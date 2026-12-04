export const SITE_CHAT_MESSAGE_CAP = 8;

export const SITE_CHAT_TEXT_MAX = 500;

export const SITE_CHAT_IP_LIMIT = 30;

export const SITE_CHAT_IP_WINDOW_MS = 60 * 60 * 1000;

export const SITE_CHAT_COOKIE = "zampell_site_chat";

export const SITE_CHAT_PAGE_ORIGIN = "https://www.zampell.com.br";

const SITE_CHAT_ORIGINS = new Set([
    "https://www.zampell.com.br",
    "https://zampell.com.br",
    "https://app.zampell.com.br",
    "https://master7ac.com.br",
    "https://www.master7ac.com.br",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]);

export function allowedSiteChatOrigin(origin: string | null): string | null {
    if (!origin) return null;
    return SITE_CHAT_ORIGINS.has(origin) ? origin : null;
}

/** Origem da lista, ou GET same-origin do widget da Zampell (sem header Origin). */
export function siteChatRequestAllowed(origin: string | null, fetchSite: string | null): boolean {
    if (origin) return allowedSiteChatOrigin(origin) !== null;
    return fetchSite === "same-origin";
}

export function siteChatPageUrl(key: string): string {
    return `${SITE_CHAT_PAGE_ORIGIN}/chat/${key}`;
}

/** WhatsApp do cadastro da empresa. Sem DDI 55 válido, o chat não inventa outro número. */
export function companyWhatsappHref(raw: string | null | undefined): string | null {
    const digits = (raw ?? "").replace(/\D/gu, "");
    if (!/^55\d{10,11}$/u.test(digits)) return null;
    return `https://wa.me/${digits}`;
}

export function siteChatReplies(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const replies: string[] = [];
    for (const item of raw) {
        if (typeof item !== "string") continue;
        const text = item.replace(/\s+/gu, " ").trim();
        if (text.length < 1 || text.length > 80 || replies.includes(text)) continue;
        replies.push(text);
        if (replies.length >= 3) break;
    }
    return replies;
}

export const SITE_CHAT_SESSION_CAP_TEXT =
    "Esta conversa chegou no limite de 8 mensagens. Abra uma nova para continuar.";

export const SITE_CHAT_IP_CAP_TEXT =
    "Muitas mensagens neste momento. Tente de novo em alguns minutos.";

export type SiteChatRole = "user" | "assistant";

export type SiteChatLink = {
    label: string;
    url: string;
};

export type SiteChatForm =
    | { kind: "measure"; offeringId: string; offeringName: string }
    | { kind: "contact" }
    | { kind: "choice"; step: "has" | "which"; offeringId: string; offeringName: string };

export type SiteChatPriorTurn = {
    role: SiteChatRole;
    text: string;
};

