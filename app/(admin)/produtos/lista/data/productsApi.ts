import { productImagesFromApi } from "../domain/images";
import { asRecords, isRecord, str, type UnknownRecord } from "../domain/parse";
import type { CreateProductBody, UpdateProductBody } from "../domain/payload";
import { normalizeRowsFromView } from "../domain/rows";
import type {
    Category,
    FormVolume,
    NamedOption,
    ProductImage,
    Row,
    SiglaOption,
    UnitTypeOption,
} from "../domain/types";
import { formVolumesFromApi } from "../domain/volumes";

const DEFAULT_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 60_000;

export class ProductsApiError extends Error {
    constructor(
        message: string,
        readonly status: number
    ) {
        super(message);
        this.name = "ProductsApiError";
    }
}

export function errorMessage(e: unknown): string {
    const raw = e instanceof Error ? e.message : String(e);
    if (/uq_produto_embalagens_company_codigo_interno|duplicate key.*codigo_interno/i.test(raw)) {
        return 'Código interno já está em uso nesta empresa. Use "Gerar" em cada item ou escolha outro código.';
    }
    if (/idx_product_volumes_product_volume|dois tamanhos iguais/i.test(raw)) {
        return "Há dois tamanhos iguais (mesmo volume/unidade). Use um bloco só e adicione UN/CX como itens — ou diferencie o tamanho.";
    }
    return raw;
}

type RequestOptions = Omit<RequestInit, "signal" | "credentials"> & {
    fallbackError: string;
    timeoutMs?: number;
};

async function requestJson(path: string, { fallbackError, timeoutMs = DEFAULT_TIMEOUT_MS, ...init }: RequestOptions) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(path, { ...init, credentials: "include", signal: controller.signal });
        const json: unknown = await res.json().catch(() => ({}));
        const body: UnknownRecord = isRecord(json) ? json : {};
        if (!res.ok) throw new ProductsApiError(str(body.error, fallbackError), res.status);
        return body;
    } catch (e: unknown) {
        if (e instanceof ProductsApiError) throw e;
        if (controller.signal.aborted) throw new ProductsApiError("Tempo esgotado ao falar com o servidor.", 0);
        throw new ProductsApiError(errorMessage(e), 0);
    } finally {
        clearTimeout(timer);
    }
}

function jsonInit(method: "POST" | "PATCH", body: unknown): Pick<RequestInit, "method" | "headers" | "body"> {
    return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function categoriesFrom(v: unknown): Category[] {
    return asRecords(v).map((c) => ({ id: str(c.id), name: typeof c.name === "string" ? c.name : "" }));
}

export type ProductListData = {
    rows: Row[];
    categories: Category[];
    siglas: SiglaOption[];
    unitTypes: UnitTypeOption[];
};

export async function fetchProductList(): Promise<ProductListData> {
    const json = await requestJson("/api/admin/products", { fallbackError: "falha ao carregar" });
    return {
        rows: normalizeRowsFromView(json.rows),
        categories: categoriesFrom(json.categories),
        siglas: asRecords(json.siglas).map((s) => ({ id: str(s.id), sigla: str(s.sigla).toUpperCase() })),
        unitTypes: asRecords(json.unitTypes).map((u) => ({ id: str(u.id), sigla: str(u.sigla) })),
    };
}

export async function fetchCategories(): Promise<Category[]> {
    const json = await requestJson("/api/admin/products/categories", { fallbackError: "falha ao carregar categorias" });
    return categoriesFrom(json.categories);
}

export async function createCategory(name: string): Promise<string> {
    const json = await requestJson("/api/admin/products/categories", {
        ...jsonInit("POST", { name: name.trim() }),
        fallbackError: "falha ao criar categoria",
    });
    return str(json.id);
}

export async function createSigla(sigla: string, descricao: string): Promise<SiglaOption> {
    const json = await requestJson("/api/admin/products/siglas", {
        ...jsonInit("POST", { sigla: sigla.trim(), descricao: descricao.trim() || null }),
        fallbackError: "falha ao criar sigla",
    });
    return { id: str(json.id), sigla: str(json.sigla, sigla.trim().toUpperCase()) };
}

export async function createUnitType(sigla: string, descricao: string): Promise<UnitTypeOption> {
    const json = await requestJson("/api/admin/products/unit-types", {
        ...jsonInit("POST", { sigla: sigla.trim(), descricao: descricao.trim() || null }),
        fallbackError: "falha ao criar medida",
    });
    return { id: str(json.id), sigla: str(json.sigla, sigla.trim()) };
}

export async function searchProductNames(q: string): Promise<NamedOption[]> {
    const qs = new URLSearchParams({ q: q.trim() });
    const json = await requestJson(`/api/admin/products/names?${qs}`, { fallbackError: "falha na busca" });
    return asRecords(json.products).map((p) => ({ id: str(p.id), name: str(p.name) }));
}

export async function nextCodigoInterno(reserved: readonly string[] = []): Promise<string> {
    const json = await requestJson("/api/admin/products/next-codigo", {
        ...jsonInit("POST", { reserved: [...reserved] }),
        fallbackError: "falha ao gerar código",
    });
    return str(json.codigo);
}

export async function setProductActive(productId: string, isActive: boolean): Promise<void> {
    await requestJson(`/api/admin/products/${productId}`, {
        ...jsonInit("PATCH", { toggle_only: true, is_active: isActive }),
        fallbackError: "falha ao atualizar status",
    });
}

export type ProductDetail = {
    name: string;
    categoryId: string;
    isActive: boolean;
    venderComEstoqueZero: boolean;
    volumes: FormVolume[];
    acompanhamentoIds: string[];
};

/** `null` quando a API responde OK mas sem produto. */
export async function fetchProductDetail(productId: string, embalagemId: string): Promise<ProductDetail | null> {
    const qs = new URLSearchParams({ embalagem_id: embalagemId });
    const json = await requestJson(`/api/admin/products/${productId}?${qs}`, { fallbackError: "falha ao carregar" });
    const prod = json.product;
    if (!isRecord(prod)) return null;
    return {
        name: str(prod.name),
        categoryId: str(prod.category_id),
        isActive: Boolean(prod.is_active),
        venderComEstoqueZero: prod.vender_com_estoque_zero !== false,
        volumes: formVolumesFromApi(prod.volumes),
        acompanhamentoIds: Array.isArray(json.acompanhamento_ids) ? json.acompanhamento_ids.map(String) : [],
    };
}

export async function createProduct(body: CreateProductBody): Promise<{ productId: string | null }> {
    const json = await requestJson("/api/admin/products", {
        ...jsonInit("POST", body),
        fallbackError: "falha ao criar",
    });
    return { productId: json.product_id ? str(json.product_id) : null };
}

export async function updateProduct(productId: string, body: UpdateProductBody): Promise<void> {
    await requestJson(`/api/admin/products/${productId}`, {
        ...jsonInit("PATCH", body),
        fallbackError: "falha ao salvar",
    });
}

/** Produto já vendido não é apagado: o servidor só desativa (`deactivated: true`). */
export async function deleteProduct(productId: string): Promise<{ deactivated: boolean }> {
    const json = await requestJson(`/api/admin/products/${productId}`, {
        method: "DELETE",
        fallbackError: "falha ao excluir",
    });
    return { deactivated: json.action === "deactivated" };
}

export async function fetchProductImages(productId: string): Promise<ProductImage[]> {
    const json = await requestJson(`/api/admin/products/${productId}/images`, {
        fallbackError: "falha ao carregar imagens",
    });
    return productImagesFromApi(json.images);
}

export type ImageTarget = { embalagemId?: string | null; volumeId?: string | null };

export async function uploadProductImage(productId: string, file: File, target: ImageTarget = {}): Promise<void> {
    const formData = new FormData();
    formData.append("product_id", productId);
    formData.append("file", file);
    formData.append("is_primary", "true");
    if (target.embalagemId) formData.append("produto_embalagem_id", target.embalagemId);
    else if (target.volumeId) formData.append("product_volume_id", target.volumeId);
    await requestJson("/api/products/upload-image", {
        method: "POST",
        body: formData,
        fallbackError: "upload_failed",
        timeoutMs: UPLOAD_TIMEOUT_MS,
    });
}

export async function deleteProductImage(productId: string, imageId: string): Promise<void> {
    await requestJson(`/api/admin/products/${productId}/images?image_id=${encodeURIComponent(imageId)}`, {
        method: "DELETE",
        fallbackError: "delete_failed",
    });
}
