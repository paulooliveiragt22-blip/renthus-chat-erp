import { brlToNumber, formatBRLInput } from "@/lib/orders/helpers";
import { asRecords, roundedInt, str } from "./parse";
import type { FormItem, FormVolume, SiglaOption } from "./types";

export function isUnSigla(sigla: string): boolean {
    const s = sigla.toUpperCase();
    return s === "UN" || s === "UNIDADE";
}

/** Embalagem que agrupa unidades (CX, fardo…): recebe os atalhos →UN. */
export function isCaseItem(it: FormItem): boolean {
    return !isUnSigla(it.siglaLabel) && (it.siglaLabel.toUpperCase() === "CX" || it.fator_conversao > 1);
}

export function centsToBRLInput(value: number): string {
    return formatBRLInput(String(Math.round(value * 100)));
}

export function newFormVolume(): FormVolume {
    return {
        id: crypto.randomUUID(),
        volume_quantidade: "",
        id_unit_type: null,
        unitLabel: "ml",
        estoque_atual: "",
        estoque_minimo: "",
        items: [],
    };
}

/** Item novo herda o nome do irmão no mesmo volume e começa como UN. */
export function newFormItem(vol: FormVolume | undefined, siglas: readonly SiglaOption[]): FormItem {
    const un = siglas.find((s) => s.sigla === "UN") ?? siglas[0];
    const siblingName =
        vol?.items.find((i) => i.descricao.trim())?.descricao.trim() ?? vol?.items[0]?.descricao.trim() ?? "";
    return {
        id: crypto.randomUUID(),
        id_sigla_comercial: un?.id ?? "",
        siglaLabel: un?.sigla ?? "",
        descricao: siblingName,
        detalhes: "",
        informacoes: "",
        serve_ate: "",
        fator_conversao: 1,
        preco_venda: "0,00",
        preco_custo: "0,00",
        codigo_interno: "",
        codigo_barras_ean: "",
        tags: "",
        estoque: "",
        estoque_minimo: "",
        is_active: true,
    };
}

export function updateVolume(prev: FormVolume[], volId: string, updates: Partial<FormVolume>): FormVolume[] {
    return prev.map((v) => (v.id === volId ? { ...v, ...updates } : v));
}

export function removeVolume(prev: FormVolume[], volId: string): FormVolume[] {
    return prev.filter((v) => v.id !== volId);
}

export function appendItem(prev: FormVolume[], volId: string, item: FormItem): FormVolume[] {
    return prev.map((v) => (v.id === volId ? { ...v, items: [...v.items, item] } : v));
}

export function removeItem(prev: FormVolume[], volId: string, itemId: string): FormVolume[] {
    return prev.map((v) => (v.id === volId ? { ...v, items: v.items.filter((i) => i.id !== itemId) } : v));
}

export function updateItem(
    prev: FormVolume[],
    volId: string,
    itemId: string,
    updates: Partial<FormItem>
): FormVolume[] {
    return prev.map((v) =>
        v.id === volId ? { ...v, items: v.items.map((i) => (i.id === itemId ? { ...i, ...updates } : i)) } : v
    );
}

export function applyCodigo(prev: FormVolume[], itemId: string, codigo: string): FormVolume[] {
    return prev.map((v) => ({
        ...v,
        items: v.items.map((i) => (i.id === itemId ? { ...i, codigo_interno: codigo } : i)),
    }));
}

function fatorOf(it: FormItem): number {
    return Math.max(1, it.fator_conversao);
}

function mapVolumeItems(
    prev: FormVolume[],
    volId: string,
    fn: (it: FormItem) => FormItem
): FormVolume[] {
    return prev.map((v) => (v.id === volId ? { ...v, items: v.items.map(fn) } : v));
}

/** Custo da UN = custo da CX ÷ fator. Só pré-preenche o formulário; o servidor grava o que vier. */
export function applyCustoToUn(prev: FormVolume[], volId: string, itemCx: FormItem): FormVolume[] {
    const custoUn = brlToNumber(itemCx.preco_custo) / fatorOf(itemCx);
    let done = false;
    return mapVolumeItems(prev, volId, (it) => {
        if (done || !isUnSigla(it.siglaLabel)) return it;
        done = true;
        return { ...it, preco_custo: centsToBRLInput(custoUn) };
    });
}

/** Custo de cada CX = custo da UN × fator da CX. */
export function applyCustoToCx(prev: FormVolume[], volId: string, itemUn: FormItem): FormVolume[] {
    const custoUn = brlToNumber(itemUn.preco_custo);
    return mapVolumeItems(prev, volId, (it) =>
        isUnSigla(it.siglaLabel) ? it : { ...it, preco_custo: centsToBRLInput(custoUn * fatorOf(it)) }
    );
}

/** Estoque da UN = estoque da CX × fator. */
export function applyEstoqueToUn(prev: FormVolume[], volId: string, itemCx: FormItem): FormVolume[] {
    const fator = fatorOf(itemCx);
    const estoque = String(roundedInt(itemCx.estoque) * fator);
    const estoqueMin = String(roundedInt(itemCx.estoque_minimo) * fator);
    let done = false;
    return mapVolumeItems(prev, volId, (it) => {
        if (done || !isUnSigla(it.siglaLabel)) return it;
        done = true;
        return { ...it, estoque, estoque_minimo: estoqueMin };
    });
}

/** Estoque de cada CX = estoque da UN ÷ fator da CX. */
export function applyEstoqueToCx(prev: FormVolume[], volId: string, itemUn: FormItem): FormVolume[] {
    const estoqueUn = roundedInt(itemUn.estoque);
    const estoqueMinUn = roundedInt(itemUn.estoque_minimo);
    return mapVolumeItems(prev, volId, (it) => {
        if (isUnSigla(it.siglaLabel)) return it;
        const fator = fatorOf(it);
        return {
            ...it,
            estoque: String(Math.round(estoqueUn / fator)),
            estoque_minimo: String(Math.round(estoqueMinUn / fator)),
        };
    });
}

function priceToInput(v: unknown): string {
    return v != null ? centsToBRLInput(Number(v)) : "0,00";
}

/** `GET /api/admin/products/:id` → volumes do formulário. Estoque do item = estoque do volume ÷ fator. */
export function formVolumesFromApi(volumes: unknown): FormVolume[] {
    return asRecords(volumes).map((v) => {
        const volEstoque = Number(v.estoque_atual ?? 0);
        const volEstoqueMin = Number(v.estoque_minimo ?? 0);
        const items: FormItem[] = asRecords(v.items).map((it) => {
            const fator = Math.max(1, Number(it.fator_conversao ?? 1));
            return {
                id: str(it.id) || crypto.randomUUID(),
                id_sigla_comercial: str(it.id_sigla_comercial),
                siglaLabel: str(it.sigla),
                descricao: str(it.descricao),
                detalhes: str(it.detalhes),
                informacoes: str(it.informacoes),
                serve_ate: it.serve_ate != null && it.serve_ate !== "" ? String(it.serve_ate) : "",
                fator_conversao: fator,
                preco_venda: priceToInput(it.preco_venda),
                preco_custo: priceToInput(it.preco_custo),
                codigo_interno: str(it.codigo_interno),
                codigo_barras_ean: str(it.codigo_barras_ean),
                tags: str(it.tags),
                estoque: String(volEstoque > 0 ? Math.round(volEstoque / fator) : 0),
                estoque_minimo: String(volEstoqueMin >= 0 ? Math.round(volEstoqueMin / fator) : 0),
                is_acompanhamento: Boolean(it.is_acompanhamento),
                is_active: it.is_active !== false,
            };
        });
        return {
            id: str(v.volume_id) || crypto.randomUUID(),
            volume_quantidade: v.volume_quantidade != null ? String(v.volume_quantidade) : "",
            id_unit_type: v.id_unit_type != null ? String(v.id_unit_type) : null,
            unitLabel: str(v.unit_sigla, "ml"),
            estoque_atual: String(volEstoque),
            estoque_minimo: String(volEstoqueMin),
            items,
        };
    });
}

/**
 * Depois de salvar, ids temporários de item viram ids reais. Resolve o id real do item
 * `pendingItemId` casando sigla + código interno com o snapshot anterior.
 */
export function resolveSavedItemId(
    before: readonly FormVolume[],
    after: readonly FormVolume[],
    pendingItemId: string
): string {
    if (after.some((v) => v.items.some((i) => i.id === pendingItemId))) return pendingItemId;
    const old = before.flatMap((v) => v.items).find((i) => i.id === pendingItemId);
    if (!old) return pendingItemId;
    const match = after
        .flatMap((v) => v.items)
        .find((i) => i.id_sigla_comercial === old.id_sigla_comercial && i.codigo_interno === old.codigo_interno);
    return match?.id ?? pendingItemId;
}
