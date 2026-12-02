export type UnknownRecord = Record<string, unknown>;

export function isRecord(v: unknown): v is UnknownRecord {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function asRecords(v: unknown): UnknownRecord[] {
    return Array.isArray(v) ? v.filter(isRecord) : [];
}

export function str(v: unknown, fallback = ""): string {
    return v == null ? fallback : String(v);
}

export function strOrNull(v: unknown): string | null {
    return v == null ? null : String(v);
}

export function numOrNull(v: unknown): number | null {
    return v == null ? null : Number(v);
}

/** Inteiro a partir de texto livre ("1,5" → 2); vazio/inválido → 0. */
export function roundedInt(v: string): number {
    return Math.round(Number(v.replaceAll(",", ".")) || 0);
}
