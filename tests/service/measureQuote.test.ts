import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildServicePrompt } from "../../src/service/application/servicePrompt";
import {
    centsFromReaisInput,
    parseMeasureText,
    speakMeasureQuote,
} from "../../src/service/domain/measureQuote";
import { speakOfferings } from "../../src/service/domain/offeringSpeech";
import { toolsForTurn } from "../../src/service/domain/serviceTools";
import { CASE_STAGE_LABELS, type ServiceProfileView } from "../../src/service/domain/types";

const profile = (measureQuotesEnabled: boolean): ServiceProfileView => ({
    preset: "servico",
    contextText: "",
    agendaEnabled: true,
    casesEnabled: true,
    cancelEnabled: false,
    rescheduleEnabled: false,
    measureQuotesEnabled,
    timeZone: "America/Cuiaba",
    labels: CASE_STAGE_LABELS,
});

describe("orçamento por medida", () => {
    it("lê 5x2m como 10 m² e não inventa o total", () => {
        assert.deepEqual(parseMeasureText("5x2m"), { ok: true, widthMm: 5000, heightMm: 2000 });
        assert.deepEqual(parseMeasureText("5,5 m x 2 metros"), { ok: true, widthMm: 5500, heightMm: 2000 });
        const missingUnit = parseMeasureText("5x2");
        const several = parseMeasureText("5x2m e 3x1m");
        assert.equal(missingUnit.ok, false);
        assert.equal(several.ok, false);
        if (!missingUnit.ok) assert.equal(missingUnit.code, "need_unit");
        if (!several.ok) assert.equal(several.code, "not_rectangle");
        const copied = speakMeasureQuote({
            name: "Fachada ACM",
            widthMm: 5000,
            heightMm: 2000,
            unitPriceCents: 35000,
            amountCents: 1,
        });
        assert.match(copied, /10 m²/);
        assert.match(copied, /R\$ 0,01/);
        assert.equal(copied.includes("3.500"), false);
        assert.equal(centsFromReaisInput("350,00"), 35000);
        assert.equal(centsFromReaisInput("1.250,50"), 125050);
    });

    it("liga a ferramenta só na empresa que ativou, e a vitrine continua falando de planos", () => {
        assert.equal(toolsForTurn(profile(false), "site").includes("price_quote"), false);
        assert.equal(toolsForTurn(profile(true), "site").includes("price_quote"), true);
        assert.match(buildServicePrompt(profile(false), "site"), /Planos/);
        const quote = buildServicePrompt(profile(true), "site");
        assert.equal(quote.includes("Planos"), false);
        assert.match(quote, /price_quote/);
        assert.match(quote, /offering_id/);
    });

    it("m² e sob consulta não viram preço fechado", () => {
        const speech = speakOfferings([
            {
                id: "1",
                name: "Fachada em ACM",
                description: null,
                durationMin: null,
                priceCents: 75000,
                linkUrl: null,
                linkLabel: null,
                kind: "produto",
                quoteMode: "m2",
            },
            {
                id: "2",
                name: "Móveis planejados",
                description: null,
                durationMin: null,
                priceCents: null,
                linkUrl: null,
                linkLabel: null,
                kind: "produto",
                quoteMode: "human",
            },
        ]);
        assert.match(speech, /Fachada em ACM: orçamento por m², com largura e altura/u);
        assert.match(speech, /Móveis planejados: sob consulta, com foto ou projeto/u);
        assert.equal(speech.includes("750"), false);
    });
});
