import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import {
    DEFAULT_INDEXNOW_KEY,
    indexNowKeyPath,
    isIndexNowEnabled,
    resolveIndexNowKey,
} from "../../../lib/geo/indexNowKey";
import { submitIndexNowUrls } from "../../../lib/geo/submitIndexNow";

describe("indexNowKey", () => {
    it("usa a chave canônica e o path na raiz", () => {
        assert.equal(resolveIndexNowKey({}), DEFAULT_INDEXNOW_KEY);
        assert.equal(indexNowKeyPath({}), `/${DEFAULT_INDEXNOW_KEY}.txt`);
    });

    it("aceita override válido e rejeita inválido", () => {
        assert.equal(resolveIndexNowKey({ INDEXNOW_KEY: "abc12345" }), "abc12345");
        assert.equal(resolveIndexNowKey({ INDEXNOW_KEY: "bad!" }), DEFAULT_INDEXNOW_KEY);
    });

    it("respeita INDEXNOW_ENABLED=0", () => {
        assert.equal(isIndexNowEnabled({}), true);
        assert.equal(isIndexNowEnabled({ INDEXNOW_ENABLED: "0" }), false);
        assert.equal(isIndexNowEnabled({ INDEXNOW_ENABLED: "false" }), false);
    });
});

describe("submitIndexNowUrls", () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        globalThis.fetch = originalFetch;
        mock.restoreAll();
    });

    it("não chama a API quando desabilitado", async () => {
        const fetchMock = mock.fn(async () => new Response(null, { status: 200 }));
        globalThis.fetch = fetchMock as unknown as typeof fetch;
        const results = await submitIndexNowUrls(["https://app.zampell.com.br/c/loja"], {
            INDEXNOW_ENABLED: "0",
        });
        assert.equal(results.length, 0);
        assert.equal(fetchMock.mock.calls.length, 0);
    });

    it("agrupa por host e aceita 202", async () => {
        const fetchMock = mock.fn(async () => new Response(null, { status: 202 }));
        globalThis.fetch = fetchMock as unknown as typeof fetch;
        const results = await submitIndexNowUrls(
            [
                "https://app.zampell.com.br/c/a",
                "https://www.zampell.com.br/",
                "https://app.zampell.com.br/c/b",
            ],
            {}
        );
        assert.equal(results.length, 2);
        assert.ok(results.every((r) => r.ok));
        assert.equal(fetchMock.mock.calls.length, 2);
        const bodies: Array<{ host: string; urlList: string[] }> = [];
        for (const c of fetchMock.mock.calls) {
            const args = c.arguments as unknown as [string, RequestInit?];
            bodies.push(JSON.parse(String(args[1]?.body)));
        }
        const appBatch = bodies.find((b) => b.host === "app.zampell.com.br");
        assert.ok(appBatch);
        assert.equal(appBatch.urlList.length, 2);
    });
});
