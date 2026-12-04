import { displayLabel, SITE_CONTACT_ASK } from "@/src/service/domain/offeringSpeech";
import { parseMeasureText, type ParsedMeasure } from "@/src/service/domain/measureQuote";
import type { SiteChatForm, SiteChatPriorTurn } from "@/src/service/domain/siteChat";
import type { ServiceOfferingView } from "@/src/service/domain/types";

export type SiteQuoteDecision =
    | { kind: "price"; offering: ServiceOfferingView; widthMm: number; heightMm: number }
    | { kind: "ask-has"; offering: ServiceOfferingView; reply: string; form: Extract<SiteChatForm, { kind: "choice" }> }
    | { kind: "ask-which"; offering: ServiceOfferingView; reply: string; form: Extract<SiteChatForm, { kind: "choice" }> }
    | { kind: "ask-measure"; offering: ServiceOfferingView; reply: string; form: Extract<SiteChatForm, { kind: "measure" }> }
    | { kind: "ask-contact"; offering: ServiceOfferingView; reply: string; form: SiteChatForm };

const MEASURE_IN_TEXT = /(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m|metros?|cent[ií]metros?|mil[ií]metros?)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m|metros?|cent[ií]metros?|mil[ií]metros?)?/iu;

export const SITE_QUOTE_HAS = "Você já tem as medidas ou o projeto?";
export const SITE_QUOTE_WHICH = "O que você tem: projeto ou medidas?";
export const SITE_QUOTE_MEASURE = "Informe a largura e a altura.";
export const SITE_QUOTE_HANDOFF = "Vou passar para uma pessoa da equipe.";
export const SITE_QUOTE_SPECIALIST = "Converse com nosso especialista para melhores condições.";

export function siteQuoteForm(
    text: string,
    offerings: readonly ServiceOfferingView[],
    offeringId?: string | null,
    prior: readonly SiteChatPriorTurn[] = []
): SiteQuoteDecision | null {
    const last = lastAssistant(prior);
    const step = quoteStep(last);
    const offering = offeringById(offerings, offeringId) ?? matchQuoteOffering(last ?? "", offerings) ?? matchQuoteOffering(text, offerings);
    if (!offering) return null;
    if (step === "has" && offering.quoteMode === "m2") return answerHas(text, offering);
    if (step === "which" && offering.quoteMode === "m2") return answerWhich(text, offering);
    if (step === "measure" && offering.quoteMode === "m2") {
        const measure = extractMeasure(text);
        if (measure.ok) return { kind: "price", offering, widthMm: measure.widthMm, heightMm: measure.heightMm };
        return askMeasure(offering);
    }
    if (step) return null;
    if (offering.quoteMode === "human") return askContact(offering);
    if (offering.quoteMode === "m2") return askHas(offering);
    return null;
}

export function matchQuoteOffering(
    text: string,
    offerings: readonly ServiceOfferingView[]
): ServiceOfferingView | null {
    const hay = fold(text);
    const quoted = offerings.filter((row) => row.quoteMode === "m2" || row.quoteMode === "human");
    const exact = quoted
        .map((row) => ({ row, name: fold(row.name) }))
        .filter((item) => item.name.length >= 3 && hay.includes(item.name))
        .sort((left, right) => right.name.length - left.name.length);
    if (exact[0]) return exact[0].row;
    const loose = quoted.filter((row) => {
        const words = fold(row.name).split(/[^a-z0-9]+/u).filter((word) => word.length > 3).slice(0, 2);
        return words.length > 0 && words.every((word) => hay.includes(word) || hay.includes(`${word}s`));
    });
    if (loose.length === 1) return loose[0]!;
    // Ex.: "revestimento em ACM" → única oferta com "acm" (fachada).
    const byToken = quoted.filter((row) => {
        const words = fold(row.name).split(/[^a-z0-9]+/u).filter((word) => word.length >= 3);
        return words.some((word) => hay.includes(word) || hay.includes(`${word}s`));
    });
    return byToken.length === 1 ? byToken[0]! : null;
}

export function extractMeasure(raw: string): ParsedMeasure {
    const direct = parseMeasureText(raw);
    if (direct.ok) return direct;
    const found = MEASURE_IN_TEXT.exec(raw);
    if (!found) return direct;
    return parseMeasureText(found[0]);
}

function answerHas(text: string, offering: ServiceOfferingView): SiteQuoteDecision {
    const picked = pick(text);
    if (picked === "nao") return askContact(offering);
    if (picked === "sim") return askWhich(offering);
    return askHas(offering);
}

function answerWhich(text: string, offering: ServiceOfferingView): SiteQuoteDecision {
    const picked = pick(text);
    if (picked === "medidas") return askMeasure(offering);
    if (picked === "projeto") return askContact(offering);
    return askWhich(offering);
}

function askHas(offering: ServiceOfferingView): SiteQuoteDecision {
    const offeringName = displayLabel(offering.name);
    return {
        kind: "ask-has",
        offering,
        reply: `${offeringName}. ${SITE_QUOTE_HAS}`,
        form: { kind: "choice", step: "has", offeringId: offering.id, offeringName },
    };
}

function askWhich(offering: ServiceOfferingView): SiteQuoteDecision {
    const offeringName = displayLabel(offering.name);
    return {
        kind: "ask-which",
        offering,
        reply: `${offeringName}. ${SITE_QUOTE_WHICH}`,
        form: { kind: "choice", step: "which", offeringId: offering.id, offeringName },
    };
}

function askMeasure(offering: ServiceOfferingView): SiteQuoteDecision {
    const offeringName = displayLabel(offering.name);
    return {
        kind: "ask-measure",
        offering,
        reply: `${offeringName}. ${SITE_QUOTE_MEASURE}`,
        form: { kind: "measure", offeringId: offering.id, offeringName },
    };
}

function askContact(offering: ServiceOfferingView): SiteQuoteDecision {
    const offeringName = displayLabel(offering.name);
    return {
        kind: "ask-contact",
        offering,
        reply: `${offeringName}. ${SITE_QUOTE_HANDOFF} ${SITE_CONTACT_ASK}`,
        form: { kind: "contact" },
    };
}

function pick(text: string): "sim" | "nao" | "medidas" | "projeto" | null {
    const value = fold(text).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/gu, " ").trim();
    if (value === "sim" || value === "s" || value === "tenho" || value === "ja tenho") return "sim";
    if (value === "nao" || value === "n" || value === "nao tenho") return "nao";
    if (value === "medidas" || value === "medida") return "medidas";
    if (value === "projeto") return "projeto";
    return null;
}

function quoteStep(text: string | null): "has" | "which" | "measure" | null {
    if (!text) return null;
    if (text.includes(SITE_QUOTE_HAS)) return "has";
    if (text.includes(SITE_QUOTE_WHICH)) return "which";
    if (text.includes(SITE_QUOTE_MEASURE)) return "measure";
    const folded = fold(text);
    if (/(?:ja|voce|vc)\s+tem.{0,40}medidas?.{0,20}projeto|medidas?.{0,20}(?:ou|e)\s+(?:o |um )?projeto/u.test(folded)) {
        return "has";
    }
    if (/o que voce tem|projeto ou medidas|medidas ou projeto/u.test(folded)) return "which";
    if (/informe a largura|largura e a altura|largura e altura/u.test(folded)) return "measure";
    return null;
}

function lastAssistant(prior: readonly SiteChatPriorTurn[]): string | null {
    for (let index = prior.length - 1; index >= 0; index -= 1) {
        const turn = prior[index];
        if (turn?.role === "assistant" && turn.text.trim().length > 0) return turn.text;
    }
    return null;
}

function offeringById(
    offerings: readonly ServiceOfferingView[],
    offeringId: string | null | undefined
): ServiceOfferingView | null {
    if (!offeringId) return null;
    return offerings.find((row) => row.id === offeringId) ?? null;
}

function fold(value: string): string {
    return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
