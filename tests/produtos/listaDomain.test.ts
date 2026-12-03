import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
    initialFormState,
    MAX_ACOMPANHAMENTOS,
    productFormReducer,
    toggleAcomp,
} from "../../app/(admin)/produtos/lista/domain/formReducer";
import { resolveItemImages } from "../../app/(admin)/produtos/lista/domain/images";
import {
    buildCreateBody,
    buildUpdateBody,
    findDuplicateCodigoInterno,
    hasDuplicateProductVolume,
    parseServeAte,
    reservedCodigoInternos,
    validateProductForm,
    type ProductDraft,
} from "../../app/(admin)/produtos/lista/domain/payload";
import { filterRows, normalizeRowsFromView, rowStats, rowVolumeText } from "../../app/(admin)/produtos/lista/domain/rows";
import { addTagChip, parseTagChips } from "../../app/(admin)/produtos/lista/domain/tags";
import type { FormItem, FormVolume, ProductImage } from "../../app/(admin)/produtos/lista/domain/types";
import {
    applyCustoToCx,
    applyCustoToUn,
    applyEstoqueToCx,
    applyEstoqueToUn,
    formVolumesFromApi,
    isCaseItem,
    newFormItem,
    resolveSavedItemId,
} from "../../app/(admin)/produtos/lista/domain/volumes";

function item(overrides: Partial<FormItem>): FormItem {
    return {
        id: "it",
        id_sigla_comercial: "s-un",
        siglaLabel: "UN",
        descricao: "",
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
        ...overrides,
    };
}

function volume(items: FormItem[], overrides: Partial<FormVolume> = {}): FormVolume {
    return {
        id: "v1",
        volume_quantidade: "350",
        id_unit_type: "ut-ml",
        unitLabel: "ml",
        estoque_atual: "",
        estoque_minimo: "",
        items,
        ...overrides,
    };
}

const un = item({ id: "un", siglaLabel: "UN", preco_custo: "3,00", estoque: "24", estoque_minimo: "12" });
const cx = item({
    id: "cx",
    id_sigla_comercial: "s-cx",
    siglaLabel: "CX",
    fator_conversao: 12,
    preco_custo: "30,00",
    estoque: "3",
    estoque_minimo: "1",
});

describe("lista de produtos — conversão UN ↔ CX", () => {
    it("custo da UN = custo da CX ÷ fator", () => {
        const [v] = applyCustoToUn([volume([un, cx])], "v1", cx);
        assert.equal(v.items[0].preco_custo, "2,50");
        assert.equal(v.items[1].preco_custo, "30,00");
    });

    it("custo da CX = custo da UN × fator", () => {
        const [v] = applyCustoToCx([volume([un, cx])], "v1", un);
        assert.equal(v.items[1].preco_custo, "36,00");
        assert.equal(v.items[0].preco_custo, "3,00");
    });

    it("estoque da UN = estoque da CX × fator (inclui mínimo)", () => {
        const [v] = applyEstoqueToUn([volume([un, cx])], "v1", cx);
        assert.equal(v.items[0].estoque, "36");
        assert.equal(v.items[0].estoque_minimo, "12");
    });

    it("estoque da CX = estoque da UN ÷ fator, arredondado", () => {
        const [v] = applyEstoqueToCx([volume([item({ ...un, estoque: "30" }), cx])], "v1", un);
        assert.equal(v.items[1].estoque, "2");
    });

    it("só mexe no volume indicado", () => {
        const other = volume([item({ id: "un2" })], { id: "v2" });
        const [, v2] = applyCustoToUn([volume([un, cx]), other], "v1", cx);
        assert.equal(v2, other);
    });

    it("fator 0 é tratado como 1 (sem divisão por zero)", () => {
        const [v] = applyCustoToUn([volume([un, cx])], "v1", { ...cx, fator_conversao: 0 });
        assert.equal(v.items[0].preco_custo, "30,00");
    });

    it("isCaseItem: CX ou fator > 1, nunca UN", () => {
        assert.equal(isCaseItem(cx), true);
        assert.equal(isCaseItem(un), false);
        assert.equal(isCaseItem(item({ siglaLabel: "FARD", fator_conversao: 6 })), true);
        assert.equal(isCaseItem(item({ siglaLabel: "PAC", fator_conversao: 1 })), false);
    });
});

describe("lista de produtos — formulário", () => {
    it("item novo herda o nome do irmão e começa em UN", () => {
        const it2 = newFormItem(volume([item({ descricao: " HEINEKEN " })]), [
            { id: "s-cx", sigla: "CX" },
            { id: "s-un", sigla: "UN" },
        ]);
        assert.equal(it2.descricao, "HEINEKEN");
        assert.equal(it2.id_sigla_comercial, "s-un");
    });

    it("formVolumesFromApi divide o estoque do volume pelo fator do item", () => {
        const [v] = formVolumesFromApi([
            {
                volume_id: "vol-1",
                estoque_atual: 36,
                estoque_minimo: 12,
                items: [
                    { id: "a", sigla: "UN", fator_conversao: 1, preco_venda: 4.5 },
                    { id: "b", sigla: "CX", fator_conversao: 12, preco_custo: 30 },
                ],
            },
        ]);
        assert.equal(v.id, "vol-1");
        assert.equal(v.unitLabel, "ml");
        assert.deepEqual(
            v.items.map((i) => [i.estoque, i.estoque_minimo]),
            [
                ["36", "12"],
                ["3", "1"],
            ]
        );
        assert.equal(v.items[0].preco_venda, "4,50");
        assert.equal(v.items[1].preco_custo, "30,00");
    });

    it("resolveSavedItemId casa id temporário por sigla + código interno", () => {
        const before = [volume([item({ id: "tmp", id_sigla_comercial: "s-cx", codigo_interno: "INT-9" })])];
        const after = [volume([item({ id: "real", id_sigla_comercial: "s-cx", codigo_interno: "INT-9" })])];
        assert.equal(resolveSavedItemId(before, after, "tmp"), "real");
        assert.equal(resolveSavedItemId(after, after, "real"), "real");
    });

    it("parseServeAte aceita 1–99", () => {
        assert.equal(parseServeAte("4"), 4);
        assert.equal(parseServeAte(""), null);
        assert.equal(parseServeAte("0"), null);
        assert.equal(parseServeAte("150"), null);
    });

    const state: ProductDraft = {
        categoryId: "cat",
        name: " skol ",
        isActive: true,
        venderComEstoqueZero: false,
        isAccomp: false,
        acompanhamentoIds: ["x"],
        volumes: [volume([un, cx]), volume([], { id: "vazio" })],
    };

    it("validação segue a ordem categoria → nome (só criar) → volumes → código duplicado", () => {
        assert.equal(validateProductForm("create", { ...state, categoryId: "" }), "Selecione uma categoria.");
        assert.equal(validateProductForm("create", { ...state, name: " " }), "Informe ou selecione o nome do produto.");
        assert.equal(validateProductForm("edit", { ...state, name: "" }), null);
        assert.equal(
            validateProductForm("edit", { ...state, volumes: [volume([])] }),
            "Adicione pelo menos um volume com itens."
        );
        const dupVol = volume([
            item({ id: "a", codigo_interno: "INT-10" }),
            item({ id: "b", id_sigla_comercial: "s-cx", siglaLabel: "CX", codigo_interno: " int-10 " }),
        ]);
        assert.equal(findDuplicateCodigoInterno([dupVol]), "int-10");
        assert.match(
            String(validateProductForm("create", { ...state, volumes: [dupVol] })),
            /INT-10|int-10/
        );
        assert.deepEqual(reservedCodigoInternos([dupVol], "a"), ["int-10"]);
    });

    it("rejeita dois tamanhos iguais (ex.: dois blocos sem medida)", () => {
        const a = volume([item({ id: "1" })], { id: "va", volume_quantidade: "", id_unit_type: null });
        const b = volume([item({ id: "2" })], { id: "vb", volume_quantidade: "", id_unit_type: null });
        assert.equal(hasDuplicateProductVolume([a, b]), true);
        assert.match(
            String(validateProductForm("create", { ...state, volumes: [a, b] })),
            /dois tamanhos iguais/i
        );
        assert.equal(
            hasDuplicateProductVolume([
                volume([item({ id: "1" })], { id: "v1", volume_quantidade: "350", id_unit_type: "ut-ml" }),
                volume([item({ id: "2" })], { id: "v2", volume_quantidade: "600", id_unit_type: "ut-ml" }),
            ]),
            false
        );
        assert.equal(
            hasDuplicateProductVolume([
                volume([item({ id: "1" })], { id: "v1", volume_quantidade: "P", id_unit_type: null }),
                volume([item({ id: "2" })], { id: "v2", volume_quantidade: "G", id_unit_type: null }),
            ]),
            false
        );
    });

    it("payload de criação: sem ids, nome em maiúsculas, ignora volume vazio", () => {
        const body = buildCreateBody(state);
        assert.equal(body.name, "SKOL");
        assert.equal(body.volumes.length, 1);
        assert.equal("id" in body.volumes[0], false);
        assert.equal("is_active" in body.volumes[0].items[0], false);
        assert.deepEqual(body.acompanhamento_ids, []);
        assert.equal(body.volumes[0].items[1].preco_custo, 30);
        assert.equal(body.volumes[0].items[0].estoque, "24");
        assert.equal(body.volumes[0].volume_quantidade, "350");
    });

    it("payload preserva tamanho textual (não força Number)", () => {
        const body = buildCreateBody({
            ...state,
            volumes: [volume([un], { volume_quantidade: "P" })],
        });
        assert.equal(body.volumes[0].volume_quantidade, "P");
    });

    it("payload de edição: leva ids reais e is_active por item; acompanhamento só se marcado", () => {
        const body = buildUpdateBody({ ...state, isAccomp: true, name: "" });
        assert.equal(body.name, undefined);
        assert.equal(body.volumes[0].volume_id, "v1");
        assert.equal(body.volumes[0].items[1].id, "cx");
        assert.equal(body.volumes[0].items[1].is_active, true);
        assert.equal(body.volumes[0].items[0].is_acompanhamento, true);
        assert.deepEqual(body.acompanhamento_ids, ["x"]);
    });
});

describe("lista de produtos — linhas da view", () => {
    const rows = normalizeRowsFromView([
        { id: 1, product_id: "p1", product_name: "SKOL", category_id: "c1", category_name: "Cerveja", details: "Lata", unit: "ml", volume_value: 350, unit_price: "4.5", cost_price: null, is_active: true },
        { id: 2, product_id: "p2", product_name: "COCA", unit: "galão", is_active: false, vender_com_estoque_zero: false, cost_price: 3 },
        "lixo",
    ]);

    it("normaliza tipos e descarta entrada inválida", () => {
        assert.equal(rows.length, 2);
        assert.equal(rows[0].id, "1");
        assert.equal(rows[0].unit_price, 4.5);
        assert.equal(rows[0].products.categories?.name, "Cerveja");
        assert.equal(rows[1].unit, "none");
        assert.equal(rows[1].products.categories, null);
        assert.equal(rows[1].vender_com_estoque_zero, false);
        assert.equal(rows[0].vender_com_estoque_zero, true);
    });

    it("volume formatado com unidade da linha", () => {
        assert.equal(rowVolumeText(rows[0]), "350 ml");
        assert.equal(rowVolumeText(rows[1]), null);
    });

    it("busca por categoria, detalhe ou nome; stats contam custo faltando", () => {
        assert.deepEqual(filterRows(rows, " cerv ").map((r) => r.id), ["1"]);
        assert.deepEqual(filterRows(rows, "coca").map((r) => r.id), ["2"]);
        assert.deepEqual(rowStats(rows), { total: 2, active: 1, inactive: 1, missingCost: 1 });
    });
});

describe("lista de produtos — reducer do formulário", () => {
    const [row] = normalizeRowsFromView([{ id: "e1", product_id: "p1", category_id: "c1", category_name: "Cerveja" }]);

    it("abrir edição limpa o estado anterior e já traz a categoria da linha", () => {
        const dirty = productFormReducer(initialFormState, { type: "patch", patch: { name: "LIXO", isAccomp: true } });
        const s = productFormReducer(dirty, { type: "openEdit", row });
        assert.equal(s.mode, "edit");
        assert.equal(s.loading, true);
        assert.equal(s.name, "");
        assert.equal(s.isAccomp, false);
        assert.equal(s.categoryId, "c1");
    });

    it("dados carregados marcam acompanhamento se algum item já é acompanhamento", () => {
        const opened = productFormReducer(initialFormState, { type: "openEdit", row });
        const s = productFormReducer(opened, {
            type: "editLoaded",
            data: {
                name: "SKOL",
                categoryId: "c1",
                isActive: true,
                venderComEstoqueZero: true,
                acomp: [],
                volumes: [volume([item({ is_acompanhamento: true })])],
            },
        });
        assert.equal(s.isAccomp, true);
        assert.equal(s.loading, false);
    });

    it("fechar volta ao estado inicial", () => {
        const opened = productFormReducer(initialFormState, { type: "openCreate" });
        assert.deepEqual(productFormReducer(opened, { type: "close" }), initialFormState);
    });

    it(`acompanhamentos: alterna e respeita o máximo de ${MAX_ACOMPANHAMENTOS}`, () => {
        const a = { id: "a", name: "A" };
        const b = { id: "b", name: "B" };
        const c = { id: "c", name: "C" };
        assert.deepEqual(toggleAcomp([a, b], c), [a, b]);
        assert.deepEqual(toggleAcomp([a, b], a), [b]);
        assert.deepEqual(toggleAcomp([a], b), [a, b]);
    });
});

describe("lista de produtos — tags e imagens", () => {
    it("chips: separa por vírgula/;/quebra, ignora duplicata case-insensitive", () => {
        assert.deepEqual(parseTagChips("latinha, gelada;  skolzinha\n"), ["latinha", "gelada", "skolzinha"]);
        assert.deepEqual(addTagChip(["latinha"], " gelada, "), ["latinha", "gelada"]);
        assert.equal(addTagChip(["latinha"], "LATINHA"), null);
        assert.equal(addTagChip([], "  "), null);
    });

    it("foto da embalagem cai para volume e depois para produto, preferindo a principal", () => {
        const img = (id: string, o: Partial<ProductImage>): ProductImage => ({
            id,
            url: `${id}.jpg`,
            thumbnail_url: null,
            is_primary: false,
            product_volume_id: null,
            produto_embalagem_id: null,
            ...o,
        });
        const images = [
            img("p1", {}),
            img("p2", { is_primary: true }),
            img("vol", { product_volume_id: "v1" }),
            img("emb", { produto_embalagem_id: "cx" }),
        ];
        const forCx = resolveItemImages(images, "v1", "cx");
        assert.equal(forCx.item?.id, "emb");
        assert.equal(forCx.volume?.id, "vol");
        assert.equal(forCx.product?.id, "p2");
        assert.equal(resolveItemImages(images, "v9", "un").volume, null);
    });
});
