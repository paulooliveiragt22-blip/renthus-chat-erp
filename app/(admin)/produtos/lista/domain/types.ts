export type Unit = "none" | "ml" | "l" | "kg";

export type Category = { id: string; name: string };
export type SiglaOption = { id: string; sigla: string };
export type UnitTypeOption = { id: string; sigla: string };
export type NamedOption = { id: string; name: string };

export type ProductImage = {
    id: string;
    url: string;
    thumbnail_url: string | null;
    is_primary: boolean;
    product_volume_id: string | null;
    produto_embalagem_id: string | null;
};

export type RowProduct = {
    name: string | null;
    category_id: string | null;
    categories: Category | null;
};

/** Linha da `view_produtos_lista` (uma por embalagem UN, com dados da CX irmã). */
export type Row = {
    id: string;
    product_id: string;
    details: string | null;
    id_unit_type: string | null;
    volume_value: number | null;
    volume_formatado: string | null;
    unit_type_sigla: string | null;
    unit: Unit;
    unit_price: number;
    cost_price: number | null;
    tags: string | null;
    codigo_barras_ean: string | null;
    is_acompanhamento: boolean;
    codigo_interno: string | null;
    has_case: boolean;
    case_qty: number | null;
    case_price: number | null;
    case_id: string | null;
    case_details: string | null;
    case_sigla_id: string | null;
    case_codigo_interno: string | null;
    case_codigo_barras_ean: string | null;
    is_active: boolean;
    vender_com_estoque_zero: boolean;
    product_volume_id: string | null;
    estoque_un: number | null;
    estoque_cx: number | null;
    products: RowProduct;
};

export type FormItem = {
    id: string;
    id_sigla_comercial: string;
    siglaLabel: string;
    /** produto_embalagens.descricao */
    descricao: string;
    /** produto_embalagens.detalhes — ingredientes; o bot responde "o que tem nesse…" com isto. */
    detalhes: string;
    /** produto_embalagens.informacoes — preparo / info extra. */
    informacoes: string;
    /** produto_embalagens.serve_ate — vazio = não informado. */
    serve_ate: string;
    fator_conversao: number;
    preco_venda: string;
    preco_custo: string;
    codigo_interno: string;
    codigo_barras_ean: string;
    tags: string;
    estoque: string;
    estoque_minimo: string;
    is_acompanhamento?: boolean;
    /** produto_embalagens.is_active — some do PDV/chat/cardápio quando false. */
    is_active: boolean;
};

export type FormVolume = {
    id: string;
    volume_quantidade: string;
    id_unit_type: string | null;
    unitLabel: string;
    estoque_atual: string;
    estoque_minimo: string;
    items: FormItem[];
};

export type ProductFormMode = "create" | "edit";
