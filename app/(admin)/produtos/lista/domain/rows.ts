import { numOrNull, asRecords, str, strOrNull } from "./parse";
import type { Row, Unit } from "./types";

const UNITS: readonly Unit[] = ["ml", "l", "kg", "none"];

function toUnit(v: unknown): Unit {
    return UNITS.find((u) => u === v) ?? "none";
}

export function unitLabel(u: Unit): string {
    if (u === "l") return "L";
    if (u === "none") return "";
    return u;
}

/** Normaliza linhas da `view_produtos_lista` (estrutura flat) para `Row`. */
export function normalizeRowsFromView(input: unknown): Row[] {
    return asRecords(input).map((r) => {
        const catId = strOrNull(r.category_id);
        return {
            id: str(r.id),
            product_id: str(r.product_id),
            details: strOrNull(r.details),
            volume_value: strOrNull(r.volume_value),
            volume_formatado: strOrNull(r.volume_formatado),
            unit_type_sigla: strOrNull(r.unit_type_sigla),
            unit: toUnit(r.unit),
            unit_price: Number(r.unit_price ?? 0),
            cost_price: numOrNull(r.cost_price),
            tags: strOrNull(r.tags),
            codigo_barras_ean: strOrNull(r.codigo_barras_ean),
            is_acompanhamento: Boolean(r.is_acompanhamento),
            codigo_interno: strOrNull(r.codigo_interno),
            has_case: Boolean(r.has_case),
            case_id: strOrNull(r.case_id),
            case_qty: numOrNull(r.case_qty),
            case_price: numOrNull(r.case_price),
            case_details: strOrNull(r.case_details),
            case_sigla_id: strOrNull(r.case_sigla_id),
            case_codigo_interno: strOrNull(r.case_codigo_interno),
            case_codigo_barras_ean: strOrNull(r.case_codigo_barras_ean),
            id_unit_type: strOrNull(r.id_unit_type),
            is_active: Boolean(r.is_active),
            vender_com_estoque_zero: r.vender_com_estoque_zero !== false,
            product_volume_id: strOrNull(r.product_volume_id),
            estoque_un: numOrNull(r.estoque_un),
            estoque_cx: numOrNull(r.estoque_cx),
            products: {
                name: strOrNull(r.product_name),
                category_id: catId,
                categories: catId ? { id: catId, name: str(r.category_name) } : null,
            },
        };
    });
}

export function hasMissingCost(r: Row): boolean {
    return r.cost_price == null || r.cost_price === 0;
}

export function rowVolumeText(r: Row): string | null {
    if (r.volume_formatado) return r.volume_formatado;
    if (r.volume_value == null) return null;
    if (r.unit_type_sigla) return `${r.volume_value} ${r.unit_type_sigla}`;
    if (r.unit !== "none") return `${r.volume_value} ${unitLabel(r.unit)}`;
    return String(r.volume_value);
}

/** Nome curto usado na escolha de acompanhamentos ("Cerveja Lata 350ml"). */
export function rowDisplayName(r: Row): string {
    return [r.products.categories?.name, r.details].filter(Boolean).join(" ") || r.products.name || "—";
}

export function filterRows(rows: readonly Row[], search: string): Row[] {
    const s = search.trim().toLowerCase();
    if (!s) return [...rows];
    return rows.filter((r) =>
        [r.products.categories?.name, r.details, r.products.name].some((x) => (x ?? "").toLowerCase().includes(s))
    );
}

export type RowStats = { total: number; active: number; inactive: number; missingCost: number };

export function rowStats(rows: readonly Row[]): RowStats {
    const active = rows.filter((r) => r.is_active).length;
    return {
        total: rows.length,
        active,
        inactive: rows.length - active,
        missingCost: rows.filter(hasMissingCost).length,
    };
}
