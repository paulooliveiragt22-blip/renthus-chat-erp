import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { executeServiceTurn } from "../../src/service/application/executeServiceTurn";
import { formFrom } from "../../src/service/adapters/site/siteChatRpc";
import { SITE_QUOTE_HAS, SITE_QUOTE_MEASURE, SITE_QUOTE_SPECIALIST, SITE_QUOTE_WHICH, siteQuoteForm } from "../../src/service/domain/siteQuoteForm";
import { CASE_STAGE_LABELS, type ServiceOfferingView, type ServiceProfileView } from "../../src/service/domain/types";
import type { ServiceTurnPorts } from "../../src/service/ports/serviceTurnPorts";

const FACHADA = "11111111-1111-4111-8111-111111111111";
const MOVEIS = "22222222-2222-4222-8222-222222222222";

const offerings: ServiceOfferingView[] = [
    {
        id: FACHADA,
        name: "FACHADA EM ACM",
        description: null,
        durationMin: null,
        priceCents: 75000,
        linkUrl: null,
        linkLabel: null,
        kind: "produto",
        quoteMode: "m2",
    },
    {
        id: MOVEIS,
        name: "MÓVEIS PLANEJADOS",
        description: null,
        durationMin: null,
        priceCents: null,
        linkUrl: null,
        linkLabel: null,
        kind: "produto",
        quoteMode: "human",
    },
    {
        id: "33333333-3333-4333-8333-333333333333",
        name: "LONA COM ESTRUTURA",
        description: null,
        durationMin: null,
        priceCents: 25000,
        linkUrl: null,
        linkLabel: null,
        kind: "produto",
        quoteMode: "m2",
    },
    {
        id: "44444444-4444-4444-8444-444444444444",
        name: "LONA SEM ESTRUTURA",
        description: null,
        durationMin: null,
        priceCents: 12000,
        linkUrl: null,
        linkLabel: null,
        kind: "produto",
        quoteMode: "m2",
    },
];

const profile: ServiceProfileView = {
    preset: "balcao",
    contextText: "",
    agendaEnabled: false,
    casesEnabled: false,
    cancelEnabled: false,
    rescheduleEnabled: false,
    measureQuotesEnabled: true,
    timeZone: "America/Cuiaba",
    labels: CASE_STAGE_LABELS,
};

describe("formulário de orçamento no chat do site", () => {
    it("pergunta se já tem medidas ou projeto antes da conta", () => {
        const asked = siteQuoteForm("Quero orçar uma fachada em ACM.", offerings);
        assert.equal(asked?.kind, "ask-has");
        if (asked?.kind !== "ask-has") return;
        assert.equal(asked.form.offeringId, FACHADA);
        const prior = [{ role: "assistant" as const, text: asked.reply }];
        assert.equal(siteQuoteForm("Não", offerings, FACHADA, prior)?.kind, "ask-contact");
        assert.equal(siteQuoteForm("Sim", offerings, FACHADA, prior)?.kind, "ask-which");
        const which = [{ role: "assistant" as const, text: `Fachada em ACM. ${SITE_QUOTE_WHICH}` }];
        assert.equal(siteQuoteForm("Projeto", offerings, FACHADA, which)?.kind, "ask-contact");
        const measures = siteQuoteForm("Medidas", offerings, FACHADA, which);
        assert.equal(measures?.kind, "ask-measure");
        const sized = siteQuoteForm("5 m x 2 m", offerings, FACHADA, [
            { role: "assistant", text: `Fachada em ACM. ${SITE_QUOTE_MEASURE}` },
        ]);
        assert.equal(sized?.kind, "price");
        if (sized?.kind === "price") assert.equal(sized.widthMm, 5000);
        const lona = siteQuoteForm("quero a lona com estrutura", offerings);
        assert.equal(lona?.kind, "ask-has");
        if (lona?.kind === "ask-has") assert.match(lona.offering.name, /COM/u);
        assert.equal(siteQuoteForm("Quero orçar móveis planejados.", offerings)?.kind, "ask-contact");
        assert.match(asked.reply, new RegExp(SITE_QUOTE_HAS, "u"));
        const revestimento = siteQuoteForm("Quero orçar revestimento em ACM.", offerings);
        assert.equal(revestimento?.kind, "ask-has");
        if (revestimento?.kind === "ask-has") assert.equal(revestimento.form.offeringId, FACHADA);
        const modelAsked = siteQuoteForm("sim", offerings, null, [
            { role: "assistant", text: "Para a fachada em ACM, você já tem as medidas ou um projeto?" },
        ]);
        assert.equal(modelAsked?.kind, "ask-which");
    });

    it("não chama o modelo e devolve o formulário", async () => {
        const texts: string[] = [];
        const forms: string[] = [];
        let quoted = "";
        const ports: ServiceTurnPorts = {
            data: {
                loadProfile: async () => profile,
                listFaqs: async () => [],
                listOfferings: async () => offerings,
                listFreeSlots: async () => ({ ok: true, code: "ok", slots: [] }),
                proposeSlot: async () => ({ ok: true, code: "ok" }),
                listAppointments: async () => [],
                cancelAppointment: async () => ({ ok: false, code: "flag_off" }),
                rescheduleAppointment: async () => ({ ok: false, code: "flag_off" }),
                listOpenCases: async () => [],
                proposeCase: async () => ({ ok: true, code: "ok" }),
                confirmOpenSlot: async () => ({ ok: true, code: "ok" }),
                confirmOpenCase: async () => ({ ok: true, code: "ok" }),
                saveSiteContact: async () => ({ ok: true, code: "ok" }),
                saveTrialLead: async () => ({ ok: false, code: "flag_off" }),
                priceQuote: async (_company, offeringId, widthMm, heightMm) => {
                    quoted = `${offeringId}:${widthMm}x${heightMm}`;
                    return {
                        ok: true,
                        code: "ok",
                        name: "FACHADA EM ACM",
                        widthMm,
                        heightMm,
                        unitPriceCents: 75000,
                        amountCents: 750000,
                        pdfStatus: "awaiting_template",
                    };
                },
            },
            wallet: { begin: async () => ({ allowed: true }), settle: async () => undefined, release: async () => undefined },
            model: { run: async () => { throw new Error("modelo não entra no formulário"); } },
            reply: {
                text: async (body) => { texts.push(body); },
                buttons: async () => undefined,
                cta: async () => undefined,
                form: async (form) => { forms.push(form.kind); },
            },
            handover: { handoff: async () => undefined },
            trace: { record: async () => undefined },
        };
        const base = {
            admin: {} as never,
            companyId: "11111111-1111-4111-8111-111111111111",
            threadId: "22222222-2222-4222-8222-222222222222",
            messageId: "33333333-3333-4333-8333-333333333333",
            phoneE164: "",
            messagingChannel: "site" as const,
        };
        await executeServiceTurn({ ...base, text: "Quero orçar uma fachada em ACM." }, ports);
        assert.equal(forms[0], "choice");
        assert.match(texts[0] ?? "", new RegExp(SITE_QUOTE_HAS, "u"));
        await executeServiceTurn({
            ...base,
            text: "5 m x 2 m",
            offeringId: FACHADA,
            messageId: "44444444-4444-4444-8444-444444444444",
            priorTurns: [{ role: "assistant", text: `Fachada em ACM. ${SITE_QUOTE_MEASURE}` }],
        }, ports);
        assert.equal(quoted, `${FACHADA}:5000x2000`);
        assert.match(texts.at(-1) ?? "", /total/u);
        assert.match(texts.at(-1) ?? "", new RegExp(SITE_QUOTE_SPECIALIST, "u"));
        assert.equal(forms.at(-1), "contact");
        await executeServiceTurn({ ...base, text: "Quero móveis planejados.", messageId: "55555555-5555-4555-8555-555555555555" }, ports);
        assert.equal(forms.at(-1), "contact");
        assert.equal(formFrom([{ kind: "form", form: "measure", offeringId: FACHADA, offeringName: "Fachada em ACM" }])?.kind, "measure");
        assert.equal(formFrom([{ kind: "form", form: "contact" }])?.kind, "contact");
        assert.equal(formFrom([{ kind: "form", form: "choice", step: "has", offeringId: FACHADA, offeringName: "Fachada em ACM" }])?.kind, "choice");
    });
});
