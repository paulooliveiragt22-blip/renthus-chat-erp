import { displayLabel, SITE_CONTACT_ASK } from "@/src/service/domain/offeringSpeech";
import { parseMeasureText, type ParsedMeasure } from "@/src/service/domain/measureQuote";
import type { SiteChatForm } from "@/src/service/domain/siteChat";
import type { ServiceOfferingView } from "@/src/service/domain/types";

export type SiteQuoteDecision =
    | { kind: "price"; offering: ServiceOfferingView; widthMm: number; heightMm: number }
    | { kind: "ask-measure"; offering: ServiceOfferingView; form: Extract<SiteChatForm, { kind: "measure" }> }
    | { kind: "ask-contact"; offering: ServiceOfferingView; reply: string; form: SiteChatForm };

const MEASURE_IN_TEXT = /(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m|metros?|cent[ií]metros?|mil[ií]metros?)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m|metros?|cent[ií]metros?|mil[ií]metros?)?/iu;

export function siteQuoteForm(
    text: string,
    offerings: readonly ServiceOfferingView[],
    offeringId?: string | null
): SiteQuoteDecision | null {
    const offering = offeringById(offerings, offeringId) ?? matchQuoteOffering(text, offerings);
    if (!offering || (offering.quoteMode !== "m2" && offering.quoteMode !== "human")) return null;
    if (offering.quoteMode === "human") {
        return {
            kind: "ask-contact",
            offering,
            reply: `${displayLabel(offering.name)} fica com a equipe. ${SITE_CONTACT_ASK}`,
            form: { kind: "contact" },
        };
    }
    const measure = extractMeasure(text);
    if (measure.ok) {
        return { kind: "price", offering, widthMm: measure.widthMm, heightMm: measure.heightMm };
    }
    return {
        kind: "ask-measure",
        offering,
        form: { kind: "measure", offeringId: offering.id, offeringName: displayLabel(offering.name) },
    };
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
    return loose.length === 1 ? loose[0]! : null;
}

export function extractMeasure(raw: string): ParsedMeasure {
    const direct = parseMeasureText(raw);
    if (direct.ok) return direct;
    const found = MEASURE_IN_TEXT.exec(raw);
    if (!found) return direct;
    return parseMeasureText(found[0]);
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
