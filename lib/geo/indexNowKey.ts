import type { EnvLike } from "@/lib/env/EnvLike";

/**
 * Chave IndexNow canônica (pública por design — arquivo na raiz do host).
 * Override opcional via `INDEXNOW_KEY` (deve bater com `public/{key}.txt`).
 */
export const DEFAULT_INDEXNOW_KEY = "zampell-idx-9f2c4a8b7e1d6c03";

const KEY_RE = /^[a-zA-Z0-9-]{8,128}$/;

export function resolveIndexNowKey(env: EnvLike = process.env): string {
    const raw = env.INDEXNOW_KEY?.trim();
    if (raw && KEY_RE.test(raw)) return raw;
    return DEFAULT_INDEXNOW_KEY;
}

export function indexNowKeyPath(env: EnvLike = process.env): string {
    return `/${resolveIndexNowKey(env)}.txt`;
}

/** Desliga submits (útil em staging). Default: ligado. */
export function isIndexNowEnabled(env: EnvLike = process.env): boolean {
    const v = env.INDEXNOW_ENABLED?.trim().toLowerCase();
    if (v === "0" || v === "false" || v === "off") return false;
    return true;
}
