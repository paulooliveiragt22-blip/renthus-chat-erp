import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLlmsFullTxt, buildLlmsTxt } from "../../../lib/geo/buildLlmsTxt";

describe("buildLlmsTxt", () => {
    it("gera markdown com marca e links canônicos", () => {
        const txt = buildLlmsTxt();
        assert.match(txt, /^# Zampell/m);
        assert.match(txt, /www\.zampell\.com\.br/);
        assert.match(txt, /llms-full\.txt/);
        assert.match(txt, /sem comissão/);
    });

    it("llms-full inclui FAQ e diretório de lojas", () => {
        const full = buildLlmsFullTxt([
            {
                slug: "hamburgueria-x",
                displayName: "Hamburgueria X",
                url: "https://app.zampell.com.br/c/hamburgueria-x",
            },
        ]);
        assert.match(full, /## FAQ/);
        assert.match(full, /Preciso falar com vendedor/);
        assert.match(full, /Hamburgueria X/);
        assert.match(full, /\/c\/hamburgueria-x/);
    });
});
