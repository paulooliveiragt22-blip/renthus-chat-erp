import { reaisFromCents } from "@/src/service/domain/offeringSpeech";

export type QuoteRateUnit = "m2" | "human";

export type QuoteRateView = {
    id: string;
    name: string;
    unit: QuoteRateUnit;
    priceCents: number | null;
    active: boolean;
};

export type PricedQuote = {
    ok: true;
    code: "ok";
    name: string;
    widthMm: number;
    heightMm: number;
    unitPriceCents: number;
    amountCents: number;
    pdfStatus: "awaiting_template" | "ready";
};

export type QuoteCommand =
    | PricedQuote
    | { ok: false; code: "flag_off" | "human_only" | "no_rate" | "rate_invalid" | "not_service" };

export type ParsedMeasure =
    | { ok: true; widthMm: number; heightMm: number }
    | { ok: false; code: "need_unit" | "not_rectangle" };

const MEASURE = /^(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?$/iu;

export function parseMeasureText(raw: string): ParsedMeasure {
    const text = raw
        .trim()
        .toLowerCase()
        .replace(/\s+/gu, " ")
        .replace(/mil[ií]metros?/gu, "mm")
        .replace(/cent[ií]metros?/gu, "cm")
        .replace(/metros?/gu, "m");
    if ((text.match(/[x×]/gu) ?? []).length !== 1) return { ok: false, code: "not_rectangle" };
    const match = MEASURE.exec(text);
    if (!match) return { ok: false, code: "not_rectangle" };
    const leftUnit = match[2] ?? "";
    const rightUnit = match[4] ?? "";
    if (leftUnit && rightUnit && leftUnit !== rightUnit) return { ok: false, code: "not_rectangle" };
    const unit = leftUnit || rightUnit;
    if (!unit) return { ok: false, code: "need_unit" };
    const widthMm = toMm(match[1] ?? "", unit);
    const heightMm = toMm(match[3] ?? "", unit);
    if (widthMm == null || heightMm == null) return { ok: false, code: "not_rectangle" };
    return { ok: true, widthMm, heightMm };
}

export function speakMeasureQuote(input: {
    name: string;
    widthMm: number;
    heightMm: number;
    unitPriceCents: number;
    amountCents: number;
}): string {
    return `${input.name}: ${areaLabel(input.widthMm, input.heightMm)} m² × ${reaisFromCents(input.unitPriceCents)} o m², total ${reaisFromCents(input.amountCents)}.`;
}

export function centsFromReaisInput(raw: string): number | null {
    const cleaned = raw.trim().replace(/\s/gu, "").replace(/\./gu, "").replace(",", ".");
    if (!/^\d+(?:\.\d{1,2})?$/u.test(cleaned)) return null;
    const [whole, frac = ""] = cleaned.split(".");
    const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
    if (!Number.isInteger(cents) || cents < 1 || cents > 100_000_000) return null;
    return cents;
}

function areaLabel(widthMm: number, heightMm: number): string {
    const hundredths = Math.round((widthMm * heightMm) / 10_000);
    const whole = Math.trunc(hundredths / 100);
    const frac = Math.abs(hundredths % 100);
    const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/gu, ".");
    if (frac === 0) return grouped;
    const digits = String(frac).padStart(2, "0").replace(/0$/u, "");
    return `${grouped},${digits}`;
}

function toMm(raw: string, unit: string): number | null {
    const value = Number(raw.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return null;
    const factor = unit === "m" ? 1000 : unit === "cm" ? 10 : 1;
    const mm = Math.round(value * factor);
    if (mm < 1 || mm > 100_000) return null;
    return mm;
}
