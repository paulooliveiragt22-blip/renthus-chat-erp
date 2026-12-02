import type { EnvLike } from "@/lib/env/EnvLike";
import {
    isIndexNowEnabled,
    resolveIndexNowKey,
} from "@/lib/geo/indexNowKey";
import { marketingPublicPaths } from "@/lib/geo/marketingUrls";

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const TIMEOUT_MS = 8_000;
const MAX_URLS_PER_HOST = 10_000;

export type IndexNowSubmitResult = {
    host: string;
    ok: boolean;
    status: number | null;
    submitted: number;
    error?: string;
};

function groupByHost(urls: string[]): Map<string, string[]> {
    const map = new Map<string, string[]>();
    for (const raw of urls) {
        let parsed: URL;
        try {
            parsed = new URL(raw);
        } catch {
            continue;
        }
        if (parsed.protocol !== "https:") continue;
        const host = parsed.host.toLowerCase();
        const list = map.get(host) ?? [];
        if (!list.includes(parsed.toString())) list.push(parsed.toString());
        map.set(host, list);
    }
    return map;
}

async function postHostBatch(
    host: string,
    urlList: string[],
    key: string,
    timeoutMs: number
): Promise<IndexNowSubmitResult> {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
        const res = await fetch(INDEXNOW_ENDPOINT, {
            method: "POST",
            signal: ac.signal,
            headers: { "Content-Type": "application/json; charset=utf-8" },
            body: JSON.stringify({
                host,
                key,
                urlList: urlList.slice(0, MAX_URLS_PER_HOST),
            }),
        });
        // 200 = ok; 202 = chave ainda em verificação — ambos aceitam o lote.
        const ok = res.status === 200 || res.status === 202;
        return {
            host,
            ok,
            status: res.status,
            submitted: urlList.length,
            error: ok ? undefined : `http_${res.status}`,
        };
    } catch (error: unknown) {
        return {
            host,
            ok: false,
            status: null,
            submitted: urlList.length,
            error: error instanceof Error ? error.message : "fetch_failed",
        };
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Notifica o IndexNow (Bing e rede) sobre URLs HTTPS alteradas.
 * Agrupa por host — cada subdomínio precisa do arquivo `{key}.txt` na raiz.
 */
export async function submitIndexNowUrls(
    urls: string[],
    env: EnvLike = process.env,
    opts?: { timeoutMs?: number }
): Promise<IndexNowSubmitResult[]> {
    if (!isIndexNowEnabled(env) || urls.length === 0) return [];
    const key = resolveIndexNowKey(env);
    const groups = groupByHost(urls);
    const timeoutMs = opts?.timeoutMs ?? TIMEOUT_MS;
    const jobs = [...groups.entries()].map(([host, list]) =>
        postHostBatch(host, list, key, timeoutMs)
    );
    return Promise.all(jobs);
}

/** Fire-and-forget: não atrasa a resposta HTTP do caller. */
export function notifyIndexNowUrls(urls: string[], env: EnvLike = process.env): void {
    if (!isIndexNowEnabled(env) || urls.length === 0) return;
    void submitIndexNowUrls(urls, env).then((results) => {
        for (const r of results) {
            if (!r.ok) {
                console.warn("[indexnow]", r.host, r.status, r.error ?? "failed");
            }
        }
    });
}

export function marketingIndexNowUrls(): string[] {
    return marketingPublicPaths().map((p) => p.url);
}
