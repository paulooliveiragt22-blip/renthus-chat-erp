import { brlToNumber } from "@/lib/orders/helpers";
import { roundedInt } from "./parse";
import type { FormItem, FormVolume, ProductFormMode } from "./types";

type ItemPayloadBase = {
    id_sigla_comercial: string;
    descricao: string | null;
    detalhes: string | null;
    informacoes: string | null;
    serve_ate: number | null;
    fator_conversao: number;
    preco_venda: number;
    preco_custo: number | null;
    codigo_interno: string | null;
    codigo_barras_ean: string | null;
    tags: string | null;
    is_acompanhamento: boolean;
    estoque: string | null;
    estoque_minimo: string | null;
};

type VolumePayloadBase = {
    volume_quantidade: string | null;
    id_unit_type: string | null;
    estoque_atual: number;
    estoque_minimo: number;
};

export type CreateVolumePayload = VolumePayloadBase & { items: ItemPayloadBase[] };

export type EditVolumePayload = VolumePayloadBase & {
    id: string;
    volume_id: string;
    items: Array<ItemPayloadBase & { id: string; is_active: boolean }>;
};

export type ProductDraft = {
    categoryId: string;
    name: string;
    isActive: boolean;
    venderComEstoqueZero: boolean;
    isAccomp: boolean;
    acompanhamentoIds: readonly string[];
    volumes: readonly FormVolume[];
};

type BodyBase = {
    category_id: string;
    is_active: boolean;
    vender_com_estoque_zero: boolean;
    acompanhamento_ids: string[];
};

export type CreateProductBody = BodyBase & { name: string; volumes: CreateVolumePayload[] };
export type UpdateProductBody = BodyBase & { name?: string; volumes: EditVolumePayload[] };

/** 1–99 pessoas; qualquer outra coisa vira "não informado". */
export function parseServeAte(raw: string): number | null {
    const n = Number(raw.replaceAll(/\D/g, ""));
    return Number.isFinite(n) && n >= 1 && n <= 99 ? Math.floor(n) : null;
}

function itemPayload(it: FormItem, isAccomp: boolean): ItemPayloadBase {
    const estoque = it.estoque ? roundedInt(it.estoque) : null;
    const estoqueMin = it.estoque_minimo ? roundedInt(it.estoque_minimo) : null;
    return {
        id_sigla_comercial: it.id_sigla_comercial,
        descricao: it.descricao.trim().toUpperCase() || null,
        detalhes: it.detalhes.trim() || null,
        informacoes: it.informacoes.trim() || null,
        serve_ate: parseServeAte(it.serve_ate),
        fator_conversao: Math.max(1, it.fator_conversao),
        preco_venda: brlToNumber(it.preco_venda),
        preco_custo: brlToNumber(it.preco_custo) || null,
        codigo_interno: it.codigo_interno.trim() || null,
        codigo_barras_ean: it.codigo_barras_ean.trim() || null,
        tags: it.tags.trim() || null,
        is_acompanhamento: isAccomp,
        estoque: estoque != null && estoque > 0 ? String(estoque) : null,
        estoque_minimo: estoqueMin != null && estoqueMin >= 0 ? String(estoqueMin) : null,
    };
}

function volumePayload(vol: FormVolume): VolumePayloadBase {
    return {
        volume_quantidade: vol.volume_quantidade.trim() || null,
        id_unit_type: vol.id_unit_type || null,
        estoque_atual: vol.estoque_atual ? roundedInt(vol.estoque_atual) : 0,
        estoque_minimo: vol.estoque_minimo ? roundedInt(vol.estoque_minimo) : 0,
    };
}

function volumesWithItems(volumes: readonly FormVolume[]): FormVolume[] {
    return volumes.filter((v) => v.items.length > 0);
}

export function buildCreateVolumes(volumes: readonly FormVolume[], isAccomp: boolean): CreateVolumePayload[] {
    return volumesWithItems(volumes).map((vol) => ({
        ...volumePayload(vol),
        items: vol.items.map((it) => itemPayload(it, isAccomp)),
    }));
}

export function buildEditVolumes(volumes: readonly FormVolume[], isAccomp: boolean): EditVolumePayload[] {
    return volumesWithItems(volumes).map((vol) => ({
        id: vol.id,
        volume_id: vol.id,
        ...volumePayload(vol),
        items: vol.items.map((it) => ({
            id: it.id,
            ...itemPayload(it, isAccomp),
            is_active: it.is_active !== false,
        })),
    }));
}

/** Códigos já preenchidos no formulário (para o "Gerar" não devolver o mesmo INT-N). */
export function reservedCodigoInternos(
    volumes: readonly FormVolume[],
    exceptItemId?: string
): string[] {
    const out: string[] = [];
    for (const vol of volumes) {
        for (const it of vol.items) {
            if (exceptItemId && it.id === exceptItemId) continue;
            const code = it.codigo_interno.trim();
            if (code) out.push(code);
        }
    }
    return out;
}

/** Primeiro código repetido no formulário (case-insensitive), ou `null`. */
export function findDuplicateCodigoInterno(volumes: readonly FormVolume[]): string | null {
    const seen = new Set<string>();
    for (const vol of volumes) {
        for (const it of vol.items) {
            const code = it.codigo_interno.trim();
            if (!code) continue;
            const key = code.toLowerCase();
            if (seen.has(key)) return code;
            seen.add(key);
        }
    }
    return null;
}

/** Chave alinhada ao unique `idx_product_volumes_product_volume`. */
export function productVolumeKey(vol: Pick<FormVolume, "volume_quantidade" | "id_unit_type">): string {
    return `${vol.volume_quantidade.trim()}|${vol.id_unit_type ?? ""}`;
}

/** `true` se há dois tamanhos com o mesmo volume/unidade (inclui dois sem tamanho). */
export function hasDuplicateProductVolume(volumes: readonly FormVolume[]): boolean {
    const seen = new Set<string>();
    for (const vol of volumesWithItems(volumes)) {
        const key = productVolumeKey(vol);
        if (seen.has(key)) return true;
        seen.add(key);
    }
    return false;
}

/** Mensagem de erro para o usuário, ou `null` se o formulário pode ser enviado. */
export function validateProductForm(mode: ProductFormMode, state: ProductDraft): string | null {
    if (!state.categoryId) return "Selecione uma categoria.";
    if (mode === "create" && !state.name.trim()) return "Informe ou selecione o nome do produto.";
    if (volumesWithItems(state.volumes).length === 0) return "Adicione pelo menos um volume com itens.";
    if (hasDuplicateProductVolume(state.volumes)) {
        return "Há dois tamanhos iguais (mesmo volume/unidade). Use um bloco só e adicione UN/CX como itens — ou diferencie o tamanho.";
    }
    const dup = findDuplicateCodigoInterno(state.volumes);
    if (dup) {
        return `Código interno "${dup}" está repetido em mais de um item. Use Gerar em cada item ou deixe em branco.`;
    }
    return null;
}

function bodyBase(state: ProductDraft): BodyBase {
    return {
        category_id: state.categoryId,
        is_active: state.isActive,
        vender_com_estoque_zero: state.venderComEstoqueZero,
        acompanhamento_ids: state.isAccomp ? [...state.acompanhamentoIds] : [],
    };
}

export function buildCreateBody(state: ProductDraft): CreateProductBody {
    return {
        ...bodyBase(state),
        name: state.name.trim().toUpperCase(),
        volumes: buildCreateVolumes(state.volumes, state.isAccomp),
    };
}

export function buildUpdateBody(state: ProductDraft): UpdateProductBody {
    return {
        ...bodyBase(state),
        name: state.name.trim().toUpperCase() || undefined,
        volumes: buildEditVolumes(state.volumes, state.isAccomp),
    };
}
