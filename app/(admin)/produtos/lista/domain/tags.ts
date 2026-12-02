/** Tags livres persistidas como CSV ("latinha, gelada"). */
export function parseTagChips(value: string): string[] {
    return value
        .split(/[,;\n]+/u)
        .map((t) => t.trim())
        .filter(Boolean);
}

export function joinTagChips(chips: readonly string[]): string {
    return chips.join(", ");
}

/** Adiciona `raw` como chip, ignorando vazio e duplicata (case-insensitive). Retorna `null` se nada mudou. */
export function addTagChip(chips: readonly string[], raw: string): string[] | null {
    const next = raw.trim().replace(/[,;]+$/u, "").trim();
    if (!next) return null;
    const key = next.toLowerCase();
    if (chips.some((c) => c.toLowerCase() === key)) return null;
    return [...chips, next];
}
